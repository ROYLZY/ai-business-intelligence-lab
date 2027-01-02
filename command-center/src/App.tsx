import { useEffect, useMemo, useRef, useState } from 'react';
import { VERDICT_LABELS } from '../../competitive-intelligence-engine/src/types';
import type { ShockType } from '../../competitive-intelligence-engine/src/types';
import { PLAN_LABELS, POOL_LABELS } from './engine/budget';
import {
  buildAllocatedKeywordsCsv,
  buildMasterMarkdown,
  parseUploadedKeywordsCsv,
  parseUploadedSkusCsv,
  runFullPipeline,
} from './engine/pipeline';
import { KEYWORD_CSV_TEMPLATE, PRESET_BUNDLES, PRESSURE_STAGES, SKU_CSV_TEMPLATE } from './engine/presets';
import type { CampaignBrief, CampaignFocus, DecisionPrinciple, PlanId, PresetId, PressureStage } from './types';

type ViewTab = 'overview' | 'redteam' | 'step1' | 'step2' | 'step3' | 'step4';
const PRESET_LIST: PresetId[] = ['proart16-spark', 'tx7-pro', 'rog-azoth'];

function fmtWan(n: number | null): string {
  if (n === null) return '—';
  return n >= 10_000 ? `¥${(n / 10_000).toFixed(1)}万` : `¥${Math.round(n).toLocaleString('zh-CN')}`;
}

function fmtMoney(n: number | null): string {
  if (n === null) return '—';
  return `¥${Math.round(n).toLocaleString('zh-CN')}`;
}

function saveTextFile(filename: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('bi-lab-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [brief, setBrief] = useState<CampaignBrief>(() => structuredClone(PRESET_BUNDLES['proart16-spark'].defaultBrief));
  const [tab, setTab] = useState<ViewTab>('overview');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [animStage, setAnimStage] = useState<number>(4);
  const [activeSkuIdx, setActiveSkuIdx] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#070b14');
    try { localStorage.setItem('bi-lab-theme', theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const out = useMemo(() => runFullPipeline(brief), [brief]);
  const bundle = PRESET_BUNDLES[brief.presetId];

  function triggerAnimatedRun() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setAnimStage(0);
    [1, 2, 3, 4].forEach((stage, idx) => {
      const id = window.setTimeout(() => setAnimStage(stage), (idx + 1) * 180);
      timers.current.push(id);
    });
  }

  function selectPreset(id: PresetId) {
    setBrief(structuredClone(PRESET_BUNDLES[id].defaultBrief));
    setActiveSkuIdx(0);
    setUploadNotice('');
    triggerAnimatedRun();
  }

  function selectPressureStage(stage: PressureStage) {
    const meta = PRESSURE_STAGES[stage];
    const ref = bundle.referenceBudget;
    const nextBudget = stage === 'launch' ? ref : Math.round((ref * meta.budgetRatio) / 10_000) * 10_000;
    const baseFloor = bundle.defaultBrief.roasFloor;
    setBrief(prev => ({
      ...prev,
      pressureStage: stage,
      days: meta.days,
      budget: nextBudget,
      roasFloor: Number(Math.max(3, baseFloor + meta.roasDelta).toFixed(1)),
    }));
  }

  async function handleSkuUpload(file: File) {
    const text = await file.text();
    const skus = parseUploadedSkusCsv(text);
    if (!skus.length) {
      setUploadNotice('SKU CSV 未识别出有效行，请参考模板格式。');
      return;
    }
    setBrief(prev => ({ ...prev, customSkus: skus, customSkuFileName: file.name }));
    setActiveSkuIdx(0);
    setUploadNotice(`已载入 ${skus.length} 款 SKU（${file.name}），四步全链路已实时重算。`);
    triggerAnimatedRun();
  }

  async function handleKeywordUpload(file: File) {
    const text = await file.text();
    const kws = parseUploadedKeywordsCsv(text, file.name);
    if (!kws.length) {
      setUploadNotice('搜索词 CSV 未识别出有效词条，请参考模板格式。');
      return;
    }
    setBrief(prev => ({ ...prev, customKeywords: kws, customKeywordFileName: file.name }));
    setUploadNotice(`已载入 ${kws.length} 条搜索词（${file.name}），词包与预算拆分已更新。`);
    triggerAnimatedRun();
  }

  const { step1, step2, step3, step4, guardrails, redTeam } = out;
  const activeSkuAlloc = step4.skuAllocations[activeSkuIdx] ?? step4.skuAllocations[0];
  const passCount = guardrails.filter(g => g.status === 'pass').length;
  const blockCount = guardrails.filter(g => g.status === 'block').length;
  const survivedCount = redTeam.filter(r => r.survived).length;

  return <div className="cc-app">
    <div className="ambient-backdrop" aria-hidden="true">
      <span className="orb orb-blue" />
      <span className="orb orb-teal" />
    </div>

    <header className="topbar">
      <div className="wrap topbar-inner">
        <div className="brand-group">
          <a className="back-pill" href="../../">← 作品集</a>
          <a className="brand" href="#">
            <img className="brand-logo" src="./favicon.svg" width={30} height={30} alt="" />
            <span className="brand-copy">
              <strong>Meridian · 经纬</strong>
              <small>ROY LIU · 全域营销决策引擎</small>
            </span>
          </a>
        </div>

        <nav className="tool-jumps" aria-label="独立工具直达">
          <a href="../../industry-intelligence-engine/">01 行业</a>
          <a href="../competitive-intelligence-engine/">02 竞品</a>
          <a href="../../../marketing-strategy-sandbox/">03 沙盘</a>
          <a href="../keyword-semantic-engine/">04 词包</a>
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn-secondary pill"
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
          >{theme === 'light' ? '深色玻璃' : '极光浅色'}</button>
        </div>
      </div>
    </header>

    <main className="wrap cc-main">
      {/* 1. 统一需求入口 + 土豆姐 3 问对齐契约 */}
      <section className="glass-panel intake-card" aria-labelledby="intake-title">
        <div className="intake-top">
          <div className="intake-title-wrap">
            <h1 id="intake-title">先对齐底线，一键跑通四步决策与红队压测</h1>
          </div>
          <div className="preset-pills" role="group" aria-label="实战战役需求包">
            {PRESET_LIST.map(id => {
              const p = PRESET_BUNDLES[id];
              return <button
                key={id}
                type="button"
                className={brief.presetId === id ? 'preset-pill active' : 'preset-pill'}
                aria-pressed={brief.presetId === id}
                onClick={() => selectPreset(id)}
              >
                <strong>{p.shortTitle}</strong>
                <span>{p.badge}</span>
              </button>;
            })}
          </div>
        </div>

        <div className="intake-grid">
          <label className="field">
            <span>计划总预算（元）</span>
            <input
              type="number"
              min={50000}
              step={10000}
              value={brief.budget}
              onChange={e => setBrief(prev => ({ ...prev, budget: Math.max(0, Number(e.target.value) || 0) }))}
            />
          </label>

          <label className="field">
            <span>大促节奏与承压阶段</span>
            <select
              value={brief.pressureStage}
              onChange={e => selectPressureStage(e.target.value as PressureStage)}
            >
              {(Object.entries(PRESSURE_STAGES) as [PressureStage, typeof PRESSURE_STAGES[PressureStage]][]).map(([k, v]) => (
                <option key={k} value={k}>{v.label}（{v.tag}）</option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>竞品突发战况（自动传导至预算压力）</span>
            <select
              value={brief.shockEnabled ? brief.shockType : 'none'}
              onChange={e => {
                const v = e.target.value;
                if (v === 'none') setBrief(prev => ({ ...prev, shockEnabled: false }));
                else setBrief(prev => ({ ...prev, shockEnabled: true, shockType: v as ShockType }));
              }}
            >
              <option value="none">基准常态（无突发冲击）</option>
              <option value="price_cut">对手突袭降价 -{brief.shockIntensityPct}%</option>
              <option value="new_launch">对手新品抢跑 +{brief.shockIntensityPct}%</option>
              <option value="traffic_blitz">对手大促投流 +{brief.shockIntensityPct}%</option>
            </select>
          </label>

          <label className="field">
            <span>大促 ROAS 底线</span>
            <input
              type="number"
              min={1}
              max={30}
              step={0.5}
              value={brief.roasFloor}
              onChange={e => setBrief(prev => ({ ...prev, roasFloor: Math.max(0.5, Number(e.target.value) || 1) }))}
            />
          </label>

          <div className="intake-cta">
            <button type="button" className="btn-primary run-btn" onClick={triggerAnimatedRun}>
              一键运行四步推演
            </button>
            <button
              type="button"
              className="btn-danger-outline"
              onClick={() => setTab('redteam')}
            >
              一键搞崩测试
            </button>
            <button
              type="button"
              className={uploadOpen ? 'btn-secondary active' : 'btn-secondary'}
              aria-expanded={uploadOpen}
              onClick={() => setUploadOpen(o => !o)}
            >
              {uploadOpen ? '收起上传' : '上传需求'}
            </button>
          </div>
        </div>

        {/* 土豆姐 3 问反向对齐条（原则 / 目标 / 验收）+ 复述确认 */}
        <div className="align-strip" aria-label="三问需求对齐契约">
          <div className="align-row">
            <div className="align-item">
              <span className="align-k">01 原则 · 冲突怎么选</span>
              <div className="mini-seg" role="group" aria-label="冲突优先原则">
                {([
                  ['roas_first', '守 ROAS 底线优先'],
                  ['gmv_first', '冲 GMV 规模优先'],
                ] as [DecisionPrinciple, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={brief.alignment.principle === val}
                    onClick={() => setBrief(prev => ({ ...prev, alignment: { ...prev.alignment, principle: val } }))}
                  >{label}</button>
                ))}
              </div>
            </div>

            <div className="align-item">
              <span className="align-k">02 目标 · 货盘倾斜</span>
              <div className="mini-seg" role="group" aria-label="货盘主攻方向">
                {([
                  ['flagship_hero', '打爆旗舰高客单 (+25%)'],
                  ['balanced_scale', '多 SKU 均衡走量'],
                ] as [CampaignFocus, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={brief.alignment.focus === val}
                    onClick={() => setBrief(prev => ({ ...prev, alignment: { ...prev.alignment, focus: val } }))}
                  >{label}</button>
                ))}
              </div>
            </div>

            <div className="align-item">
              <span className="align-k">03 验收 · 复核生死线</span>
              <div className="align-selects">
                <select
                  aria-label="复盘周期"
                  value={brief.alignment.reviewWindowDays}
                  onChange={e => setBrief(prev => ({ ...prev, alignment: { ...prev.alignment, reviewWindowDays: Number(e.target.value) } }))}
                >
                  <option value={7}>7 天复盘</option>
                  <option value={14}>14 天复盘</option>
                </select>
                <select
                  aria-label="溢流预算红线"
                  value={brief.alignment.maxUnusedPct}
                  onChange={e => setBrief(prev => ({ ...prev, alignment: { ...prev.alignment, maxUnusedPct: Number(e.target.value) } }))}
                >
                  <option value={5}>溢流 ≤ 5%</option>
                  <option value={10}>溢流 ≤ 10%</option>
                  <option value={15}>溢流 ≤ 15%</option>
                </select>
              </div>
            </div>
          </div>

          <div className="restate-box" role="status">
            <span className="restate-tag">系统复述对齐</span>
            <p>
              <strong>{out.restatement}</strong>
              <span className="restate-warn"> {out.ambiguityCheck}</span>
            </p>
          </div>
        </div>

        {uploadOpen && <div className="upload-drawer">
          <div className="upload-slot">
            <div className="slot-head">
              <strong>1. 上传 SKU 清单 (CSV)</strong>
              <button type="button" className="link-btn" onClick={() => saveTextFile('SKU需求模板.csv', 'text/csv;charset=utf-8', '\uFEFF' + SKU_CSV_TEMPLATE)}>下载模板</button>
            </div>
            <input type="file" accept=".csv,.txt" aria-label="上传SKU清单CSV"
              onChange={e => { const f = e.target.files?.[0]; if (f) void handleSkuUpload(f); e.target.value = ''; }} />
            <small>{brief.customSkuFileName ? `已载入：${brief.customSkuFileName}` : `默认：${bundle.skus.length} 款内置实战 SKU`}</small>
          </div>

          <div className="upload-slot">
            <div className="slot-head">
              <strong>2. 上传搜索词表 (CSV)</strong>
              <button type="button" className="link-btn" onClick={() => saveTextFile('搜索词表模板.csv', 'text/csv;charset=utf-8', '\uFEFF' + KEYWORD_CSV_TEMPLATE)}>下载模板</button>
            </div>
            <input type="file" accept=".csv,.txt" aria-label="上传搜索词表CSV"
              onChange={e => { const f = e.target.files?.[0]; if (f) void handleKeywordUpload(f); e.target.value = ''; }} />
            <small>{brief.customKeywordFileName ? `已载入：${brief.customKeywordFileName}` : `默认：${bundle.commerceKeywords.length + bundle.adsKeywords.length} 条商智/京准通证据`}</small>
          </div>

          <div className="upload-slot wide">
            <div className="slot-head">
              <strong>3. 补充最新行业/竞品情报（实时影响 Step 1 景气分）</strong>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={brief.adoptAiLexicon}
                  onChange={e => setBrief(prev => ({ ...prev, adoptAiLexicon: e.target.checked }))}
                />
                自动启用 AI 防幻觉补词典
              </label>
            </div>
            <input
              type="text"
              placeholder="例如：小红书本地 AI 笔记爆发，或竞品主力机型突发降价促销…"
              value={brief.customIntelNote}
              onChange={e => setBrief(prev => ({ ...prev, customIntelNote: e.target.value }))}
            />
          </div>

          {uploadNotice && <p className="upload-status" role="status">{uploadNotice}</p>}
        </div>}
      </section>

      {/* 2. 四步自动化数据流管道条 */}
      <section className="pipeline-strip" aria-label="四步自动化数据管道">
        <button
          type="button"
          className={`pipe-node ${animStage >= 1 ? 'done' : 'running'} ${tab === 'step1' ? 'selected' : ''}`}
          onClick={() => setTab('step1')}
        >
          <div className="pipe-head">
            <span className="step-num">01 定风向</span>
            <span className={`pipe-badge ${step1.verdict}`}>{step1.verdictLabel}</span>
          </div>
          <strong>综合 {step1.compositeScore} 分 · {step1.independentSupports} 源</strong>
          <span className="handoff-chip">传递 → 转化景气 +{step1.handoff.demandCvrBoostPct}%</span>
        </button>

        <span className="pipe-arrow" aria-hidden="true">→</span>

        <button
          type="button"
          className={`pipe-node ${animStage >= 2 ? 'done' : 'running'} ${tab === 'step2' ? 'selected' : ''}`}
          onClick={() => setTab('step2')}
        >
          <div className="pipe-head">
            <span className="step-num">02 查竞品</span>
            <span className="pipe-badge blue">{VERDICT_LABELS[step2.analysis.self.verdict]}</span>
          </div>
          <strong>主攻 {step2.handoff.opportunityBand}</strong>
          <span className="handoff-chip">
            {brief.shockEnabled
              ? `传导 → 压测 CPC+${step2.handoff.extraCpcUpPct}% CVR-${step2.handoff.extraCvrDownPct}%`
              : `传导 → 避开 ${step2.handoff.redOceanBand} 红海`}
          </span>
        </button>

        <span className="pipe-arrow" aria-hidden="true">→</span>

        <button
          type="button"
          className={`pipe-node ${animStage >= 3 ? 'done' : 'running'} ${tab === 'step3' ? 'selected' : ''}`}
          onClick={() => setTab('step3')}
        >
          <div className="pipe-head">
            <span className="step-num">03 控预算</span>
            <span className={`pipe-badge tone-${step3.tone}`}>{step3.verdictBadge}</span>
          </div>
          <strong>{PLAN_LABELS[step3.activeRow.id]} · 拐点 {fmtWan(step3.inflectionBudget)}</strong>
          <span className="handoff-chip">传递 → 京东搜词预算 {fmtWan(step3.handoff.jdSearchBudget)}</span>
        </button>

        <span className="pipe-arrow" aria-hidden="true">→</span>

        <button
          type="button"
          className={`pipe-node ${animStage >= 4 ? 'done' : 'running'} ${tab === 'step4' ? 'selected' : ''}`}
          onClick={() => setTab('step4')}
        >
          <div className="pipe-head">
            <span className="step-num">04 落词包</span>
            <span className="pipe-badge good">已自动拆解</span>
          </div>
          <strong>去重 {step4.finalUniqueCore} 核心词 · 拦 {step4.negativeGuardCount} 冲突</strong>
          <span className="handoff-chip">交付 → {step4.skuAllocations.length} 款 SKU 词级预算表</span>
        </button>
      </section>

      {/* 3. 视图切换与统一导出栏 */}
      <div className="workspace-bar">
        <div className="apple-tabs" role="tablist" aria-label="经纬决策视图">
          {([
            ['overview', '作战总览'],
            ['redteam', `红队搞崩与门禁 (${passCount}/${guardrails.length})`],
            ['step1', '01 行业风向'],
            ['step2', '02 竞争态势'],
            ['step3', '03 预算沙盘'],
            ['step4', '04 词包分配'],
          ] as [ViewTab, string][]).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        <div className="export-bar">
          <button
            type="button"
            className="btn-primary"
            onClick={() => saveTextFile(`经纬作战方案-${brief.presetId}.md`, 'text/markdown;charset=utf-8', buildMasterMarkdown(out))}
          >下载总作战报告 (.md)</button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => saveTextFile(`经纬投放词包-${brief.presetId}.csv`, 'text/csv;charset=utf-8', buildAllocatedKeywordsCsv(out))}
          >下载投放词包 (.csv)</button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => saveTextFile(`经纬复算快照-${brief.presetId}.json`, 'application/json', JSON.stringify(out, null, 2))}
          >导出快照 (.json)</button>
        </div>
      </div>

      {/* 4. 作战总览页 */}
      {tab === 'overview' && <div className="overview-stack">
        <div className="kpi-quad">
          <article className="glass-panel kpi-card">
            <span className="kpi-label">01 行业风口判定</span>
            <strong>{step1.verdictLabel} · {step1.compositeScore}分</strong>
            <p>三道门禁（≥75分 / ≥2源 / ≥70可靠）{step1.verdict === 'act_now' ? '全过' : '部分预警'}</p>
          </article>
          <article className="glass-panel kpi-card">
            <span className="kpi-label">02 核心卡位与贴身度</span>
            <strong>{step2.handoff.opportunityBand}</strong>
            <p>最近对手 {step2.analysis.nearestRival.brand.bubbleLabel || step2.analysis.nearestRival.brand.name} · {step2.analysis.nearestRival.proximityLabel}</p>
          </article>
          <article className="glass-panel kpi-card">
            <span className="kpi-label">03 平时 GMV / 1万边际 ROI</span>
            <strong>{fmtWan(step3.activeRow.base.gmv)} · {step3.marginalRoas?.toFixed(2) ?? '—'}×</strong>
            <p>大促 ROAS {step3.activeRow.stress.roas?.toFixed(2) ?? '—'}× · 三策略上限差 {fmtWan(step3.capSpread)}</p>
          </article>
          <article className="glass-panel kpi-card">
            <span className="kpi-label">04 词包去重覆盖与降内耗</span>
            <strong>{step4.baseUniqueCore} → {step4.finalUniqueCore} 核心词</strong>
            <p>跨 SKU 重叠 {step4.baseOverlapCore} → {step4.finalOverlapCore} · 拦 {step4.negativeGuardCount} 冲突词</p>
          </article>
        </div>

        {/* 风控门禁 + 红队抗崩速览条 */}
        <section className="glass-panel proof-banner">
          <div className="proof-summary">
            <span className={blockCount > 0 ? 'proof-dot fail' : 'proof-dot ok'} />
            <strong>风控硬门禁：{passCount}/{guardrails.length} 项通过{blockCount > 0 ? `（${blockCount} 项红牌拦截）` : ''}</strong>
            <span className="sep">·</span>
            <span>红队 4 场极端拷打：<strong>{survivedCount}/4 扛住底线</strong>，{4 - survivedCount} 场已标出击穿点与应急底牌</span>
          </div>
          <button type="button" className="btn-secondary pill" onClick={() => setTab('redteam')}>查看搞崩实证与门禁账单 →</button>
        </section>

        <div className="two-col">
          <section className="glass-panel">
            <div className="panel-head">
              <h2>四池预算分账（{PLAN_LABELS[step3.activeRow.id]}）</h2>
              <button type="button" className="link-btn" onClick={() => setTab('step3')}>进沙盘细调 →</button>
            </div>
            <div className="pool-bars">
              {step3.activeRow.base.pools.map(pool => (
                <div className="pool-bar-row" key={pool.id}>
                  <div className="pool-bar-top">
                    <strong>{POOL_LABELS[pool.id]}</strong>
                    <span className="mono">{fmtWan(pool.planned)} · ROAS {pool.roas?.toFixed(2) ?? '—'}×</span>
                  </div>
                  <div className="meter"><i style={{ width: `${pool.fillPct}%` }} className={pool.capped ? 'full' : pool.fillPct >= 85 ? 'hot' : ''} /></div>
                  <div className="pool-bar-sub">
                    <span>容量已用 {pool.fillPct}%{pool.capped ? '（已触顶）' : ''}</span>
                    <span>平时归因 {fmtWan(pool.gmv)}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className={`verdict-strip tone-${step3.tone}`}>
              <strong>{step3.verdictBadge}</strong>
              <span>{step3.verdictHeadline}</span>
            </div>
          </section>

          <section className="glass-panel">
            <div className="panel-head">
              <h2>京东 × 抖音 × 小红书全域打法协同</h2>
              <button type="button" className="link-btn" onClick={() => setTab('step2')}>看完整竞品图 →</button>
            </div>
            <div className="channel-cards">
              <div className="channel-item">
                <span className="ch-tag jd">京东货架</span>
                <p>{step2.handoff.channelHighlights.jd}</p>
              </div>
              <div className="channel-item">
                <span className="ch-tag dy">抖音爆量</span>
                <p>{step2.handoff.channelHighlights.douyin}</p>
              </div>
              <div className="channel-item">
                <span className="ch-tag xhs">小红书种草</span>
                <p>{step2.handoff.channelHighlights.xiaohongshu}</p>
              </div>
            </div>
          </section>
        </div>

        <section className="glass-panel">
          <div className="panel-head">
            <h2>Step 3 → Step 4 自动预算拆解：京东搜索 {fmtWan(step4.totalSearchBudget)} 分配至各 SKU</h2>
            <button type="button" className="link-btn" onClick={() => setTab('step4')}>看词级明细 →</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>SKU</th><th>均价</th><th>核心词数</th><th>自动分配搜索预算</th><th>日均预算</th><th>拦截冲突词</th></tr>
              </thead>
              <tbody>
                {step4.skuAllocations.map(item => (
                  <tr key={item.sku.id}>
                    <th>{item.sku.title}</th>
                    <td className="mono">{item.sku.price ? fmtMoney(item.sku.price) : '—'}</td>
                    <td className="mono">{item.coreCount} 词</td>
                    <td className="mono strong">{fmtWan(item.allocatedBudget)}</td>
                    <td className="mono">{fmtMoney(item.dailyBudget)}/天</td>
                    <td className="mono muted">{item.excludedCount} 条</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>}

      {/* 红队搞崩与硬门禁页 */}
      {tab === 'redteam' && <div className="overview-stack">
        <section className="glass-panel detail-panel">
          <div className="panel-head">
            <h2>红队搞崩极限抗压实证（4 场恶意边界拷打）</h2>
            <span className="mono muted">{survivedCount} / {redTeam.length} 场守住底线</span>
          </div>
          <div className="redteam-grid">
            {redTeam.map(item => (
              <article key={item.id} className={`rt-card sev-${item.severity}`}>
                <div className="rt-head">
                  <h3>{item.title}</h3>
                  <span className={`rt-badge sev-${item.severity}`}>
                    {item.severity === 'safe' ? '扛住底线' : item.severity === 'warn' ? '临界预警' : '触发击穿'}
                  </span>
                </div>
                <p className="rt-desc">{item.attackDesc}</p>
                <div className="rt-metrics">
                  <div><span>常态/基准</span><strong className="mono">{item.baseMetric}</strong></div>
                  <div><span>极限拷打后</span><strong className="mono">{item.attackedMetric}</strong></div>
                </div>
                <p className="rt-impact">{item.impactSummary}</p>
                <p className="rt-fallback"><strong>应急底牌：</strong>{item.fallbackPlan}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="glass-panel detail-panel">
          <div className="panel-head">
            <h2>经营风控硬门禁审计账单（6 道不可绕过卡口）</h2>
            <span className="mono muted">通过 {passCount} · 预警 {guardrails.filter(g => g.status === 'warn').length} · 拦截 {blockCount}</span>
          </div>
          <div className="guard-grid">
            {guardrails.map(g => (
              <article key={g.id} className={`guard-card st-${g.status}`}>
                <div className="guard-head">
                  <span className="guard-stage">{g.stage}</span>
                  <span className={`guard-state st-${g.status}`}>
                    {g.status === 'pass' ? '通过' : g.status === 'warn' ? '预警' : '红牌拦截'}
                  </span>
                </div>
                <h3>{g.name}</h3>
                <p>{g.proof}</p>
              </article>
            ))}
          </div>
        </section>
      </div>}

      {/* Step 1 详情 */}
      {tab === 'step1' && <section className="glass-panel detail-panel">
        <div className="panel-head">
          <h2>01 行业趋势研判 · {step1.trackName}</h2>
          <a className="link-btn" href="../../industry-intelligence-engine/">打开独立行业引擎 ↗</a>
        </div>
        <div className="gate-pills">
          <span className={step1.gatesPassed.score ? 'gate ok' : 'gate fail'}>综合分 {step1.compositeScore}（门槛 ≥75）</span>
          <span className={step1.gatesPassed.supports ? 'gate ok' : 'gate fail'}>独立支持 {step1.independentSupports} 源（门槛 ≥2）</span>
          <span className={step1.gatesPassed.reliability ? 'gate ok' : 'gate fail'}>证据可靠 {step1.reliabilityScore}（门槛 ≥70）</span>
          <span className="gate handoff">{step1.handoff.rationale}</span>
        </div>
        <div className="signal-grid">
          {step1.topSignals.map(sig => (
            <article className="sub-card" key={sig.id}>
              <div className="sub-head">
                <h3>{sig.title}</h3>
                <span className="mono score-pill">{sig.score} 分</span>
              </div>
              <p>{sig.summary}</p>
              <div className="sub-meta">
                <span>来源：{sig.source}（{sig.date}）</span>
                <span>热词：{sig.hotKeywords.join(' · ')}</span>
              </div>
            </article>
          ))}
        </div>
      </section>}

      {/* Step 2 详情 */}
      {tab === 'step2' && <section className="glass-panel detail-panel">
        <div className="panel-head">
          <h2>02 竞争战略与战况传导 · {step2.shockLabel}</h2>
          <a className="link-btn" href="../competitive-intelligence-engine/">打开独立竞争地图 ↗</a>
        </div>
        <div className="gate-pills">
          <span className="gate ok">空白卡位带：{step2.handoff.opportunityBand}</span>
          <span className="gate warn">红海挤压带：{step2.handoff.redOceanBand}</span>
          <span className="gate handoff">{step2.handoff.rationale}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>品牌 / 阵营</th><th>定位</th><th>份额</th><th>均价</th><th>产品力</th><th>品牌溢价</th><th>贴身抢客度</th><th>打法判定</th></tr></thead>
            <tbody>
              {step2.analysis.evaluated.map(item => (
                <tr key={item.brand.id} className={item.brand.role === 'self' ? 'highlight-row' : ''}>
                  <th>{item.brand.name}</th>
                  <td>{item.brand.shortTag}</td>
                  <td className="mono">{item.brand.marketShare.toFixed(1)}%</td>
                  <td className="mono">{fmtMoney(item.brand.avgPrice)}</td>
                  <td className="mono">{item.productScore}</td>
                  <td className="mono">{item.premiumScore}</td>
                  <td>{item.distanceToSelf} · {item.proximityLabel}</td>
                  <td><strong>{VERDICT_LABELS[item.verdict]}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      {/* Step 3 详情 */}
      {tab === 'step3' && <section className="glass-panel detail-panel">
        <div className="panel-head">
          <h2>03 全域四池预算与精确 1 万元边际拐点</h2>
          <div className="inline-actions">
            {step3.inflectionBudget && (
              <button
                type="button"
                className="btn-primary sm"
                onClick={() => setBrief(prev => ({ ...prev, budget: step3.inflectionBudget! }))}
              >一键锁定拐点 {fmtWan(step3.inflectionBudget)}</button>
            )}
            <a className="link-btn" href="../../../marketing-strategy-sandbox/">打开独立预算沙盘 ↗</a>
          </div>
        </div>
        <div className="gate-pills">
          <span className="gate ok">生效大促压力：点击 +{step3.effectivePressure.cpcUp}% · 转化 -{step3.effectivePressure.cvrDown}% · 容量 -{step3.effectivePressure.capacityDown}%</span>
          {step3.planCaps.map(c => (
            <button
              key={c.planId}
              type="button"
              className={step3.activeRow.id === c.planId ? 'gate handoff clickable' : 'gate clickable'}
              onClick={() => setBrief(prev => ({ ...prev, strategyOverride: c.planId as PlanId }))}
            >{PLAN_LABELS[c.planId]}上限 {fmtWan(c.budget)}</button>
          ))}
          {brief.strategyOverride !== 'auto' && (
            <button type="button" className="link-btn" onClick={() => setBrief(prev => ({ ...prev, strategyOverride: 'auto' }))}>恢复自动优选</button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>品线</th><th>计划预算</th><th>平时归因 GMV</th><th>平时 ROAS</th><th>大促归因 GMV</th><th>大促 ROAS</th></tr></thead>
            <tbody>
              {step3.activeRow.lines.map(line => (
                <tr key={line.id}>
                  <th>{line.name}</th>
                  <td className="mono">{fmtWan(line.budget)}</td>
                  <td className="mono">{fmtWan(line.gmv)}</td>
                  <td className="mono">{line.roas?.toFixed(2) ?? '—'}×</td>
                  <td className="mono">{fmtWan(line.stressGmv)}</td>
                  <td className="mono">{line.stressRoas?.toFixed(2) ?? '—'}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      {/* Step 4 详情 */}
      {tab === 'step4' && <section className="glass-panel detail-panel">
        <div className="panel-head">
          <h2>04 五维语义词包与京东搜索预算自动拆解</h2>
          <a className="link-btn" href="../keyword-semantic-engine/">打开独立关键词图谱 ↗</a>
        </div>
        <div className="sku-switcher">
          {step4.skuAllocations.map((alloc, idx) => (
            <button
              key={alloc.sku.id}
              type="button"
              className={idx === activeSkuIdx ? 'sku-pill active' : 'sku-pill'}
              onClick={() => setActiveSkuIdx(idx)}
            >
              <strong>{alloc.sku.title}</strong>
              <span>{alloc.coreCount} 核心词 · 预算 {fmtWan(alloc.allocatedBudget)}</span>
            </button>
          ))}
        </div>
        {activeSkuAlloc && <>
          <div className="table-wrap">
            <table>
              <thead><tr><th>核心长尾词</th><th>来源</th><th>适配分</th><th>周期建议预算</th><th>日均预算</th><th>推荐理由</th></tr></thead>
              <tbody>
                {activeSkuAlloc.topKeywords.slice(0, 20).map(item => (
                  <tr key={item.skuId + item.keyword}>
                    <th>
                      {item.keyword}
                      {item.isAiAssisted && <span className="ai-tag">AI 补词</span>}
                    </th>
                    <td>{item.sourceLabel}</td>
                    <td className="mono">{item.score}</td>
                    <td className="mono strong">{fmtMoney(item.periodBudget)}</td>
                    <td className="mono">{fmtMoney(item.dailyBudget)}/天</td>
                    <td className="reason-cell">{item.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {activeSkuAlloc.excludedSamples.length > 0 && <div className="guard-strip">
            <strong>护栏自动拦截示例（共拦截 {activeSkuAlloc.excludedCount} 条冲突/互斥词）：</strong>
            <div className="guard-tags">
              {activeSkuAlloc.excludedSamples.map(ex => (
                <span key={ex.keyword} title={ex.reason}>{ex.keyword}</span>
              ))}
            </div>
          </div>}
        </>}
      </section>}
    </main>

    <footer className="wrap site-footer">
      <span className="footer-brand">
        <img src="./favicon.svg" width={20} height={20} alt="" />
        <span>Roy Liu · Meridian 经纬 · 同源复用四套确定性引擎，默认载入脱敏/合成样本，支持本地上传自定义需求包</span>
      </span>
      <a href="../../">返回作品集首页 ↗</a>
    </footer>
  </div>;
}

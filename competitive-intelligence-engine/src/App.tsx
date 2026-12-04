import { useMemo, useState } from 'react';
import { CounterMoveDialog } from './components/CounterMoveDialog';
import { ImportDialog } from './components/ImportDialog';
import { LandscapeMap } from './components/LandscapeMap';
import { MatrixPanel } from './components/MatrixPanel';
import { StrategyRail } from './components/StrategyRail';
import { TRACKS } from './data/tracks';
import { analyzeCompetition, defaultControls } from './model/engine';
import { VERDICT_LABELS } from './types';
import type { CounterMoveResponse, ModelControls, StrategyAnalysis, TrackDataset } from './types';

function exportBriefMarkdown(analysis: StrategyAnalysis, aiPlan: CounterMoveResponse | null) {
  const lines = [
    `# AI 竞争战略分析简报 · ${analysis.track.name}`,
    '',
    `- 数据口径：${analysis.track.subtitle}`,
    `- 模型权重：产品竞争力 ${analysis.controls.productWeight}% / 品牌溢价 ${100 - analysis.controls.productWeight}%`,
    `- 竞品冲击模拟：${analysis.controls.shockEnabled ? `${analysis.track.brands.find(b => b.id === analysis.controls.shockBrandId)?.name} 降价 -${analysis.controls.shockPriceCutPct}%` : '基准态（未开启冲击）'}`,
    `- 自身总体战略定调：**${VERDICT_LABELS[analysis.self.verdict]}**（综合竞争力 ${analysis.self.compositeScore}，坐标 X:${analysis.self.productScore} / Y:${analysis.self.premiumScore}，最近竞品 ${analysis.nearestRival.brand.name} 欧氏距离 ${analysis.nearestRival.distanceToSelf}）`,
    '',
    '## 一、品牌坐标与互动定调',
    '| 品牌 | 定位 | 份额 | 产品力 X | 品牌溢价 Y | 综合分 | 欧氏距离 | 战略判定 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...analysis.evaluated.map(item => `| ${item.brand.name} | ${item.brand.shortTag} | ${item.brand.marketShare.toFixed(1)}% | ${item.productScore} | ${item.premiumScore} | ${item.compositeScore} | ${item.distanceToSelf} | ${VERDICT_LABELS[item.verdict]} |`),
    '',
    '## 二、价格带空位与红海识别',
    `- 高潜空白带：**${analysis.opportunityBand.band}**（自身 ${analysis.opportunityBand.selfSkus} SKU / 竞品合计 ${analysis.opportunityBand.rivalSkus} SKU）`,
    `- 红海挤压带：**${analysis.redOceanBand.band}**（自身 ${analysis.redOceanBand.selfSkus} SKU / 竞品合计 ${analysis.redOceanBand.rivalSkus} SKU）`,
    '',
    '## 三、京东平台优化建议',
    ...analysis.jdActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
    '',
    '## 四、品牌战略调向建议',
    ...analysis.brandActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
  ];

  if (aiPlan) {
    lines.push(
      '',
      `## 五、Gemini 反制推演（${aiPlan.model} · ${aiPlan.generatedAt}）`,
      `> ${aiPlan.headline}`,
      '',
      '### 京东 7 天应对',
      ...aiPlan.jdPlaybook.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
      '',
      '### 品牌季度调向',
      ...aiPlan.brandPlaybook.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
    );
  }

  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `competitive-strategy-brief-${analysis.track.id}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [tracks, setTracks] = useState<TrackDataset[]>(TRACKS);
  const [trackId, setTrackId] = useState<string>(TRACKS[0].id);
  const track = tracks.find(item => item.id === trackId) ?? tracks[0];
  const [controls, setControls] = useState<ModelControls>(() => defaultControls(TRACKS[0]));
  const [focusedId, setFocusedId] = useState<string>('self');
  const [aiPlan, setAiPlan] = useState<CounterMoveResponse | null>(null);
  const [counterOpen, setCounterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  const analysis = useMemo(() => analyzeCompetition(track, controls), [track, controls]);
  const rivals = track.brands.filter(b => b.role !== 'self');
  const shockBrand = track.brands.find(b => b.id === controls.shockBrandId) ?? rivals[0];

  function selectTrack(next: TrackDataset) {
    setTrackId(next.id);
    setControls(defaultControls(next));
    setFocusedId(next.brands.find(b => b.role === 'self')?.id ?? next.brands[0].id);
    setAiPlan(null);
  }

  function handleImport(customTrack: TrackDataset) {
    setTracks(prev => [...prev.filter(item => item.id !== customTrack.id), customTrack]);
    selectTrack(customTrack);
  }

  return <div className="app-shell">
    <div className="ambient-backdrop" aria-hidden="true">
      <span className="orb orb-emerald" />
      <span className="orb orb-blue" />
    </div>

    <header className="topbar">
      <div className="wrap topbar-inner">
        <a className="brand-mark" href="../" aria-label="返回 AI Business Intelligence Lab">
          <span className="logo-badge" aria-hidden="true"><i /><i /></span>
          <span>AI Business Intelligence Lab</span>
        </a>
        <h1 className="topbar-title">AI 竞争战略分析系统</h1>
        <div className="topbar-actions">
          <span className="status-pill"><i className="live-dot" />{track.subtitle}</span>
          <button className="btn-secondary" onClick={() => setCounterOpen(true)}>AI 反制推演</button>
          <button className="btn-secondary" onClick={() => setImportOpen(true)}>导入数据</button>
          <button className="btn-primary" onClick={() => exportBriefMarkdown(analysis, aiPlan)}>导出战略简报</button>
        </div>
      </div>
    </header>

    <main className="wrap cockpit">
      <aside className="glass-panel control-rail" aria-label="赛道与模型控制">
        <section className="rail-block">
          <div className="rail-head">
            <h2>赛道与样本</h2>
          </div>
          <div className="track-list" role="listbox" aria-label="选择分析赛道">
            {tracks.map(item => <button
              key={item.id}
              className={item.id === track.id ? 'track-btn active' : 'track-btn'}
              aria-selected={item.id === track.id}
              onClick={() => selectTrack(item)}
            >
              <span>{item.name}</span>
              {item.id === track.id && <span className="check-dot" aria-hidden="true" />}
            </button>)}
          </div>
        </section>

        <section className="rail-block">
          <div className="rail-head">
            <h2>品牌焦点队列 ({analysis.evaluated.length})</h2>
            <span className="mono">份额 %</span>
          </div>
          <div className="brand-list">
            {analysis.evaluated.map(item => {
              const active = focusedId === item.brand.id;
              return <button
                key={item.brand.id}
                className={active ? 'brand-row active' : 'brand-row'}
                aria-pressed={active}
                onClick={() => setFocusedId(item.brand.id)}
              >
                <div className="brand-row-top">
                  <span className="brand-name-wrap">
                    <i className={'dot ' + (item.brand.role === 'self' ? 'self' : item.brand.role === 'premium' || item.brand.role === 'balanced' ? 'rival-blue' : 'rival-muted')} />
                    <strong>{item.brand.name}</strong>
                    {item.brand.role !== 'self' && <small>{item.brand.shortTag}</small>}
                  </span>
                  <span className="mono share-val">{item.brand.marketShare.toFixed(1)}%</span>
                </div>
                <div className="brand-row-bottom">
                  <span className="mono coord-val">X:{item.productScore} Y:{item.premiumScore}</span>
                  <span className={'verdict-chip ' + item.verdict}>{VERDICT_LABELS[item.verdict]}</span>
                </div>
              </button>;
            })}
          </div>
        </section>

        <section className="rail-block">
          <div className="rail-head">
            <h2>模型权重与推演</h2>
          </div>
          <div className="slider-field">
            <div><span>产品竞争力权重</span><strong className="mono">{controls.productWeight}%</strong></div>
            <input type="range" min={20} max={80} step={5} value={controls.productWeight}
              aria-label="产品竞争力权重"
              onChange={e => setControls(prev => ({ ...prev, productWeight: Number(e.target.value) }))} />
          </div>
          <div className="slider-field">
            <div><span>品牌溢价权重</span><strong className="mono">{100 - controls.productWeight}%</strong></div>
            <input type="range" min={20} max={80} step={5} value={100 - controls.productWeight}
              aria-label="品牌溢价权重"
              onChange={e => setControls(prev => ({ ...prev, productWeight: 100 - Number(e.target.value) }))} />
          </div>

          <div className={controls.shockEnabled ? 'shock-box active' : 'shock-box'}>
            <div className="shock-top">
              <div>
                <strong>竞品冲击假设</strong>
                <p>假设 {shockBrand?.name} 主力价位降价 -{controls.shockPriceCutPct}%</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={controls.shockEnabled}
                aria-label="开启竞品降价冲击假设"
                className={controls.shockEnabled ? 'apple-switch on' : 'apple-switch'}
                onClick={() => setControls(prev => ({ ...prev, shockEnabled: !prev.shockEnabled }))}
              ><span /></button>
            </div>
            {controls.shockEnabled && <div className="shock-controls">
              <select aria-label="选择冲击竞品" value={controls.shockBrandId}
                onChange={e => setControls(prev => ({ ...prev, shockBrandId: e.target.value }))}>
                {rivals.map(r => <option key={r.id} value={r.id}>{r.name}（{r.shortTag}）</option>)}
              </select>
              <input type="range" min={2} max={18} step={2} value={controls.shockPriceCutPct}
                aria-label="降价幅度"
                onChange={e => setControls(prev => ({ ...prev, shockPriceCutPct: Number(e.target.value) }))} />
            </div>}
          </div>
        </section>
      </aside>

      <section className="center-column">
        <LandscapeMap analysis={analysis} focusedId={focusedId} onFocus={setFocusedId} />
        <MatrixPanel analysis={analysis} focusedId={focusedId} onFocus={setFocusedId} />
      </section>

      <StrategyRail
        analysis={analysis}
        focusedId={focusedId}
        aiPlan={aiPlan}
        onOpenCounterMove={() => setCounterOpen(true)}
      />
    </main>

    <footer className="wrap site-footer">
      <span>默认展示脱敏合成数据，本地导入数据仅在浏览器内计算 · 模型 v0.1.0</span>
      <button className="text-action" onClick={() => setMethodOpen(true)}>多维竞争力与竞争空间模型口径</button>
    </footer>

    {counterOpen && <CounterMoveDialog
      analysis={analysis}
      currentPlan={aiPlan}
      onClose={() => setCounterOpen(false)}
      onApply={setAiPlan}
    />}
    {importOpen && <ImportDialog
      currentTrack={track}
      onClose={() => setImportOpen(false)}
      onImport={handleImport}
    />}
    {methodOpen && <dialog open className="glass-modal compact method-dialog" aria-labelledby="method-title">
      <div className="modal-head">
        <div>
          <h2 id="method-title">多维竞争力与竞争空间模型口径</h2>
          <p>确定性算法可复算 · AI 仅用于反制推演</p>
        </div>
        <button className="btn-ghost" onClick={() => setMethodOpen(false)}>关闭</button>
      </div>
      <div className="modal-body method-copy">
        <p><strong>1. 产品竞争力（横轴 X）</strong>：配置性价比 × 40% + 核心卖点稀缺度 × 35% + 价格带卡位完整度 × 25%。</p>
        <p><strong>2. 品牌溢价能力（纵轴 Y）</strong>：品牌心智溢价 × 45% + 高端成交占比 × 30% + 口碑复购护城河 × 25%。</p>
        <p><strong>3. 竞品冲击位移</strong>：竞品降价 p% 时，短期产品性价比上浮 0.55p，但品牌溢价折损 0.85p；自身品牌邻近档位产品力小幅承压，坚守价位可维持溢价。</p>
        <p><strong>4. 战略判定规则</strong>：结合欧氏距离、壁垒差与空白价格带自动判定「正面竞争 / 差异化切入 / 避开红海」，并联动输出京东平台优化与品牌战略调向动作。</p>
      </div>
    </dialog>}
  </div>;
}

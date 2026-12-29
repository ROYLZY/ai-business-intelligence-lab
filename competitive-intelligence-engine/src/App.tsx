import { useEffect, useMemo, useState } from 'react';
import { CounterMoveDialog } from './components/CounterMoveDialog';
import { ImportDialog } from './components/ImportDialog';
import { LandscapeMap } from './components/LandscapeMap';
import { MatrixPanel } from './components/MatrixPanel';
import { StrategyRail } from './components/StrategyRail';
import { TRACKS } from './data/tracks';
import { analyzeCompetition, defaultControls } from './model/engine';
import { SHOCK_TYPE_LABELS, VERDICT_LABELS } from './types';
import type { CounterMoveResponse, ModelControls, ShockType, StrategyAnalysis, TrackDataset } from './types';

function exportBriefMarkdown(analysis: StrategyAnalysis, aiPlan: CounterMoveResponse | null) {
  const shockName = analysis.track.brands.find(b => b.id === analysis.controls.shockBrandId)?.name ?? '竞品';
  const shockDesc = analysis.controls.shockEnabled
    ? `${shockName} ${SHOCK_TYPE_LABELS[analysis.controls.shockType]} ${analysis.controls.shockType === 'price_cut' ? '-' : '+'}${analysis.controls.shockPriceCutPct}%`
    : '基准态（未开启冲击）';
  const lines = [
    `# AI 竞争战略分析简报 · ${analysis.track.name}`,
    '',
    `- 数据口径：${analysis.track.subtitle}`,
    `- 模型权重：产品硬实力 ${analysis.controls.productWeight}% / 品牌溢价力 ${100 - analysis.controls.productWeight}%`,
    `- 战况推演：${shockDesc}`,
    `- 自身总体战略定调：**${VERDICT_LABELS[analysis.self.verdict]}**（综合竞争力 ${analysis.self.compositeScore}，坐标 X:${analysis.self.productScore} / Y:${analysis.self.premiumScore}，最近竞品 ${analysis.nearestRival.brand.name} 贴身度 ${analysis.nearestRival.distanceToSelf} · ${analysis.nearestRival.proximityLabel}）`,
    '',
    '## 一、品牌阵营坐标与打法判定',
    '| 品牌 / 阵营 | 定位 | 份额 | 均价 | 产品力 | 品牌溢价 | 贴身抢客度 | 战略判定 |',
    '| --- | --- | ---: | ---: | ---: | ---: | --- | --- |',
    ...analysis.evaluated.map(item => `| ${item.brand.name} | ${item.brand.shortTag} | ${item.brand.marketShare.toFixed(1)}% | ¥${item.brand.avgPrice.toLocaleString('zh-CN')} | ${item.productScore} | ${item.premiumScore} | ${item.distanceToSelf} (${item.proximityLabel}) | ${VERDICT_LABELS[item.verdict]} |`),
    '',
    '## 二、价格带空位与红海识别',
    `- 高潜空白带：**${analysis.opportunityBand.band}**（我方 ${analysis.opportunityBand.selfSkus} 款 / 竞品合计 ${analysis.opportunityBand.rivalSkus} 款）`,
    `- 红海挤压带：**${analysis.redOceanBand.band}**（我方 ${analysis.redOceanBand.selfSkus} 款 / 竞品合计 ${analysis.redOceanBand.rivalSkus} 款）`,
    '',
    '## 三、京东货架与京准通建议',
    ...analysis.jdActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
    '',
    '## 四、抖音内容种草协同建议',
    ...analysis.douyinActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
    '',
    '## 五、小红书内容种草协同建议',
    ...analysis.xiaohongshuActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
    '',
    '## 六、品牌长期调向建议',
    ...analysis.brandActions.map(a => `- **${a.title}**（${a.metricAnchor}）：${a.detail}`),
  ];

  if (aiPlan) {
    lines.push(
      '',
      `## 七、Gemini 反制推演（${aiPlan.model} · ${aiPlan.generatedAt}）`,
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

const SHOCK_TYPES: ShockType[] = ['price_cut', 'new_launch', 'traffic_blitz'];

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('bi-lab-theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [tracks, setTracks] = useState<TrackDataset[]>(TRACKS);
  const [trackId, setTrackId] = useState<string>(TRACKS[0].id);
  const track = tracks.find(item => item.id === trackId) ?? tracks[0];
  const [controls, setControls] = useState<ModelControls>(() => defaultControls(TRACKS[0]));
  const [focusedId, setFocusedId] = useState<string>('self');
  const [aiPlan, setAiPlan] = useState<CounterMoveResponse | null>(null);
  const [counterOpen, setCounterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#070b14');
    try { localStorage.setItem('bi-lab-theme', theme); } catch { /* ignore */ }
  }, [theme]);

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

  const shockSummaryText = controls.shockType === 'price_cut'
    ? `假设 ${shockBrand?.name} 主力降价 -${controls.shockPriceCutPct}%`
    : controls.shockType === 'new_launch'
      ? `假设 ${shockBrand?.name} 新品抢跑 +${controls.shockPriceCutPct}%`
      : `假设 ${shockBrand?.name} 大促砸投流 +${controls.shockPriceCutPct}%`;

  return <div className="app-shell">
    <div className="ambient-backdrop" aria-hidden="true">
      <span className="orb orb-emerald" />
      <span className="orb orb-blue" />
    </div>

    <header className="topbar">
      <div className="wrap topbar-inner">
        <a className="brand-mark" href="../../" aria-label="返回 Roy Liu AI Business Intelligence Lab 首页">
          <img className="brand-logo" src="./favicon.svg" width="30" height="30" alt="Roy Liu Logo" />
          <span className="brand-copy">
            <strong>Roy Liu</strong>
            <small>AI BI LAB</small>
          </span>
        </a>
        <h1 className="topbar-title">AI 竞争战略分析系统</h1>
        <div className="topbar-actions">
          <span className="status-pill"><i className="live-dot" />{track.subtitle}</span>
          <button className="btn-secondary" onClick={() => setCounterOpen(true)}>AI 反制推演</button>
          <button className="btn-secondary" onClick={() => setImportOpen(true)}>调参 / 导入</button>
          <button className="btn-primary" onClick={() => exportBriefMarkdown(analysis, aiPlan)}>导出战略简报</button>
          <button
            className="btn-secondary theme-toggle"
            type="button"
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
          >{theme === 'light' ? '深色玻璃' : '极光浅色'}</button>
        </div>
      </div>
    </header>

    <main className="wrap cockpit">
      <aside className="glass-panel control-rail" aria-label="监测品类与模型控制">
        <section className="rail-block">
          <div className="rail-head">
            <h2>监测品类</h2>
          </div>
          <div className="track-list" role="listbox" aria-label="选择监测品类">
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
            <h2>品牌阵营 ({analysis.evaluated.length})</h2>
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
                  </span>
                  <span className="mono share-val">{item.brand.marketShare.toFixed(1)}%</span>
                </div>
                <div className="brand-row-bottom">
                  <span className="mono coord-val">¥{item.brand.avgPrice.toLocaleString('zh-CN')} · X:{item.productScore} Y:{item.premiumScore}</span>
                  <span className={'verdict-chip ' + item.verdict}>{VERDICT_LABELS[item.verdict]}</span>
                </div>
              </button>;
            })}
          </div>
        </section>

        <section className="rail-block">
          <div className="rail-head">
            <h2>权重与突发战况演练</h2>
          </div>
          <div className="slider-field">
            <div><span>产品硬实力权重</span><strong className="mono">{controls.productWeight}%</strong></div>
            <input type="range" min={20} max={80} step={5} value={controls.productWeight}
              aria-label="产品硬实力权重"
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
                <strong>突发战况实时演练</strong>
                <p>{shockSummaryText}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={controls.shockEnabled}
                aria-label="开启突发战况演练"
                className={controls.shockEnabled ? 'apple-switch on' : 'apple-switch'}
                onClick={() => setControls(prev => ({ ...prev, shockEnabled: !prev.shockEnabled }))}
              ><span /></button>
            </div>
            <div className="shock-type-pills" role="group" aria-label="选择演练战况">
              {SHOCK_TYPES.map(t => <button
                key={t}
                type="button"
                className={controls.shockType === t ? 'shock-pill active' : 'shock-pill'}
                aria-pressed={controls.shockType === t}
                onClick={() => setControls(prev => ({ ...prev, shockType: t, shockEnabled: true }))}
              >{SHOCK_TYPE_LABELS[t]}</button>)}
            </div>
            {controls.shockEnabled && <div className="shock-controls">
              <select aria-label="选择演练竞品" value={controls.shockBrandId}
                onChange={e => setControls(prev => ({ ...prev, shockBrandId: e.target.value }))}>
                {rivals.map(r => <option key={r.id} value={r.id}>{r.name}（{r.shortTag}）</option>)}
              </select>
              <input type="range" min={2} max={18} step={2} value={controls.shockPriceCutPct}
                aria-label="战况冲击幅度"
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
      <span className="footer-brand">
        <img src="./favicon.svg" width="18" height="18" alt="" />
        <span>Roy Liu · 默认数据基于公开格局脱敏构建，本地修改与导入仅留在当前浏览器内计算</span>
      </span>
      <button className="text-action" onClick={() => setMethodOpen(true)}>评分口径与三战况模型说明</button>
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
          <h2 id="method-title">竞争模型与三战况推演口径</h2>
          <p>确定性算法可复算 · AI 仅用于反制预案细化</p>
        </div>
        <button className="btn-ghost" onClick={() => setMethodOpen(false)}>关闭</button>
      </div>
      <div className="modal-body method-copy">
        <p><strong>1. 产品硬实力（横轴 X）</strong>：配置性价比 × 40% + 核心卖点稀缺度 × 35% + 价格带覆盖 × 25%。</p>
        <p><strong>2. 品牌溢价力（纵轴 Y）</strong>：品牌心智溢价 × 45% + 高端成交占比 × 30% + 口碑复购护城河 × 25%。</p>
        <p><strong>3. 三大突发战况位移</strong>：突袭降价会短期拉升对手性价比但折损其品牌溢价；新品抢跑会推高对手产品力与声量；大促猛砸投流会短期拉升对手声量并抬高站内大词 CPC。</p>
        <p><strong>4. 贴身抢客度与三视角协同</strong>：距离 ≤ 22 为高度贴身抢客，22–38 为同场交锋，＞ 38 为错位安全区；同步联动输出京东货架收口、抖音内容种草截流与品牌长期调向动作。</p>
      </div>
    </dialog>}
  </div>;
}

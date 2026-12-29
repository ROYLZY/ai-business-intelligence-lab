import { useState } from 'react';
import { VERDICT_LABELS } from '../types';
import type { CounterMoveResponse, StrategyAnalysis } from '../types';

type Lens = 'all' | 'jd' | 'douyin' | 'xiaohongshu' | 'brand';

export function StrategyRail({
  analysis,
  focusedId,
  aiPlan,
  onOpenCounterMove,
}: {
  analysis: StrategyAnalysis;
  focusedId: string;
  aiPlan: CounterMoveResponse | null;
  onOpenCounterMove: () => void;
}) {
  const [lens, setLens] = useState<Lens>('all');
  const focused = analysis.evaluated.find(item => item.brand.id === focusedId) ?? analysis.self;
  const isRival = focused.brand.role !== 'self';
  const proximityVal = isRival ? focused.distanceToSelf : analysis.nearestRival.distanceToSelf;
  const proximityHint = isRival ? focused.proximityLabel : analysis.nearestRival.proximityLabel;

  return <aside className="glass-panel strategy-rail" aria-label="全域广告与战略决策建议">
    <section className="verdict-box">
      <div className="verdict-top">
        <span className="muted-label">{isRival ? `对「${focused.brand.name}」打法建议` : '自身总体战略定调'}</span>
        <span className={'verdict-chip lg ' + focused.verdict}>{VERDICT_LABELS[focused.verdict]}</span>
      </div>
      <div className="kpi-trio">
        <div className="kpi-cell">
          <strong className="mono">{focused.compositeScore.toFixed(1)}</strong>
          <span>综合竞争力</span>
        </div>
        <div className="kpi-cell">
          <strong className="mono">{focused.premiumScore.toFixed(1)}</strong>
          <span>品牌溢价力</span>
        </div>
        <div className="kpi-cell accent">
          <strong className="mono">{proximityVal.toFixed(1)}</strong>
          <span title="数值越小说明与对手客群越贴身撞车">{proximityHint}</span>
        </div>
      </div>
      <p className="verdict-reason">{focused.verdictReason}</p>
    </section>

    <div className="apple-segmented penta" role="tablist" aria-label="决策视角切换">
      <button role="tab" aria-selected={lens === 'all'} onClick={() => setLens('all')}>总览</button>
      <button role="tab" aria-selected={lens === 'jd'} onClick={() => setLens('jd')}>京东</button>
      <button role="tab" aria-selected={lens === 'douyin'} onClick={() => setLens('douyin')}>抖音</button>
      <button role="tab" aria-selected={lens === 'xiaohongshu'} onClick={() => setLens('xiaohongshu')}>小红书</button>
      <button role="tab" aria-selected={lens === 'brand'} onClick={() => setLens('brand')}>品牌</button>
    </div>

    {(lens === 'jd' || lens === 'all') && <section className="lens-group">
      <div className="lens-head">
        <h3>京东货架与京准通</h3>
        <span>承接与收口</span>
      </div>
      <div className="action-stack">
        {analysis.jdActions.map(card => <article key={card.title} className="action-card">
          <div className="action-top">
            <h4>{card.title}</h4>
            <span className="anchor-pill mono">{card.metricAnchor}</span>
          </div>
          <p>{card.detail}</p>
        </article>)}
      </div>
    </section>}

    {(lens === 'douyin' || lens === 'all') && <section className="lens-group">
      <div className="lens-head">
        <h3>抖音内容种草协同</h3>
        <span>爆量回京东</span>
      </div>
      <div className="action-stack">
        {analysis.douyinActions.map(card => <article key={card.title} className="action-card">
          <div className="action-top">
            <h4>{card.title}</h4>
            <span className="anchor-pill mono">{card.metricAnchor}</span>
          </div>
          <p>{card.detail}</p>
        </article>)}
      </div>
    </section>}

    {(lens === 'xiaohongshu' || lens === 'all') && <section className="lens-group">
      <div className="lens-head">
        <h3>小红书内容种草协同</h3>
        <span>心智回京东</span>
      </div>
      <div className="action-stack">
        {analysis.xiaohongshuActions.map(card => <article key={card.title} className="action-card">
          <div className="action-top">
            <h4>{card.title}</h4>
            <span className="anchor-pill mono">{card.metricAnchor}</span>
          </div>
          <p>{card.detail}</p>
        </article>)}
      </div>
    </section>}

    {(lens === 'brand' || lens === 'all') && <section className="lens-group">
      <div className="lens-head">
        <h3>品牌长期调向</h3>
        <span>心智与护城河</span>
      </div>
      <div className="action-stack">
        {analysis.brandActions.map(card => <article key={card.title} className="action-card">
          <div className="action-top">
            <h4>{card.title}</h4>
            <span className="anchor-pill mono">{card.metricAnchor}</span>
          </div>
          <p>{card.detail}</p>
        </article>)}
      </div>
    </section>}

    <section className="ai-preview-box">
      <div className="ai-preview-head">
        <strong>Gemini 反制推演</strong>
        <button className="text-action" onClick={onOpenCounterMove}>打开推演 →</button>
      </div>
      <p>{aiPlan ? aiPlan.headline : analysis.quickCounterMove}</p>
    </section>
  </aside>;
}

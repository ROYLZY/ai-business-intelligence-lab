import { useState } from 'react';
import { VERDICT_LABELS } from '../types';
import type { CounterMoveResponse, StrategyAnalysis } from '../types';

type Lens = 'jd' | 'brand' | 'both';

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
  const [lens, setLens] = useState<Lens>('both');
  const focused = analysis.evaluated.find(item => item.brand.id === focusedId) ?? analysis.self;
  const isRival = focused.brand.role !== 'self';

  return <aside className="glass-panel strategy-rail" aria-label="双视角战略决策建议">
    <section className="verdict-box">
      <div className="verdict-top">
        <span className="muted-label">{isRival ? `对 ${focused.brand.name} 互动策略` : '自身总体战略判定'}</span>
        <span className={'verdict-chip lg ' + focused.verdict}>{VERDICT_LABELS[focused.verdict]}</span>
      </div>
      <div className="kpi-trio">
        <div className="kpi-cell">
          <strong className="mono">{focused.compositeScore.toFixed(1)}</strong>
          <span>综合竞争力</span>
        </div>
        <div className="kpi-cell">
          <strong className="mono">{focused.premiumScore.toFixed(1)}</strong>
          <span>品牌溢价指数</span>
        </div>
        <div className="kpi-cell accent">
          <strong className="mono">{isRival ? focused.distanceToSelf.toFixed(1) : analysis.nearestRival.distanceToSelf.toFixed(1)}</strong>
          <span>{isRival ? '距自身欧氏距离' : '最近竞品距离'}</span>
        </div>
      </div>
      <p className="verdict-reason">{focused.verdictReason}</p>
    </section>

    <div className="apple-segmented full" role="tablist" aria-label="决策视角切换">
      <button role="tab" aria-selected={lens === 'jd'} onClick={() => setLens('jd')}>京东平台优化</button>
      <button role="tab" aria-selected={lens === 'brand'} onClick={() => setLens('brand')}>品牌战略调向</button>
      <button role="tab" aria-selected={lens === 'both'} onClick={() => setLens('both')}>双视角</button>
    </div>

    {(lens === 'jd' || lens === 'both') && <section className="lens-group">
      <div className="lens-head">
        <h3>京东平台优化建议</h3>
        <span>货架与投放</span>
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

    {(lens === 'brand' || lens === 'both') && <section className="lens-group">
      <div className="lens-head">
        <h3>品牌战略调向建议</h3>
        <span>心智与产品线</span>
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
        <strong>Gemini 反制预演</strong>
        <button className="text-action" onClick={onOpenCounterMove}>打开推演 →</button>
      </div>
      <p>{aiPlan ? aiPlan.headline : analysis.quickCounterMove}</p>
    </section>
  </aside>;
}

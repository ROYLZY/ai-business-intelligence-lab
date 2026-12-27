import { useState } from 'react';
import { BARRIER_LABELS } from '../types';
import type { BarrierProfile, StrategyAnalysis } from '../types';

type Tab = 'price' | 'product' | 'barriers' | 'share';

const TABS: { id: Tab; label: string }[] = [
  { id: 'price', label: '价格带分布' },
  { id: 'product', label: '产品矩阵对比' },
  { id: 'barriers', label: '竞争壁垒评估' },
  { id: 'share', label: '市场份额' },
];

const FEATURE_META = {
  lead: { text: '领先', cls: 'feat-lead' },
  parity: { text: '持平', cls: 'feat-parity' },
  gap: { text: '短板', cls: 'feat-gap' },
} as const;

export function MatrixPanel({
  analysis,
  focusedId,
  onFocus,
}: {
  analysis: StrategyAnalysis;
  focusedId: string;
  onFocus: (id: string) => void;
}) {
  const [tab, setTab] = useState<Tab>('price');
  const { track, evaluated, priceBands, opportunityBand, redOceanBand } = analysis;
  const maxSku = Math.max(1, ...track.brands.flatMap(b => b.priceBandSkus));
  const focusedBrand = evaluated.find(item => item.brand.id === focusedId && item.brand.role !== 'self') ?? analysis.nearestRival;
  const barrierKeys = Object.keys(BARRIER_LABELS) as (keyof BarrierProfile)[];

  return <section className="glass-panel matrix-card" aria-label="多维竞争分析矩阵">
    <div className="matrix-head">
      <div className="apple-segmented" role="tablist" aria-label="分析维度">
        {TABS.map(item => <button
          key={item.id}
          role="tab"
          aria-selected={tab === item.id}
          onClick={() => setTab(item.id)}
        >{item.label}</button>)}
      </div>
      {tab === 'price' && <div className="band-badges">
        <span className="band-badge whitespace"><i />{opportunityBand.band} {opportunityBand.label}</span>
        <span className="band-badge red-ocean"><i />{redOceanBand.band} {redOceanBand.label}</span>
      </div>}
    </div>

    {tab === 'price' && <div className="table-wrap">
      <table className="data-table price-table">
        <thead>
          <tr>
            <th>价格带 (RMB)</th>
            {track.brands.map(brand => <th key={brand.id} className={brand.id === focusedId ? 'col-focus' : ''}>
              <button className="th-btn" title={brand.name} onClick={() => onFocus(brand.id)}>{brand.bubbleLabel || brand.name}</button>
            </th>)}
          </tr>
        </thead>
        <tbody>
          {priceBands.map(row => <tr key={row.band} className={row.tag === 'whitespace' ? 'row-whitespace' : row.tag === 'red_ocean' ? 'row-red' : ''}>
            <th scope="row" className="band-cell">
              <span className="mono">{row.band}</span>
            </th>
            {track.brands.map(brand => {
              const count = brand.priceBandSkus[row.index] ?? 0;
              const widthPct = Math.round((count / maxSku) * 100);
              const tone = brand.role === 'self'
                ? 'bar-self'
                : row.tag === 'red_ocean' && count >= 5
                  ? 'bar-amber'
                  : brand.role === 'premium' || brand.role === 'balanced'
                    ? 'bar-blue'
                    : 'bar-muted';
              return <td key={brand.id} className={brand.id === focusedId ? 'col-focus' : ''}>
                <div className="sku-bar-cell">
                  <span className="sku-track" aria-hidden="true">
                    {count > 0 && <i className={tone} style={{ width: `${Math.max(12, widthPct)}%` }} />}
                  </span>
                  <span className={count === 0 ? 'sku-num muted' : 'sku-num'}>{count} SKU</span>
                </div>
              </td>;
            })}
          </tr>)}
        </tbody>
      </table>
    </div>}

    {tab === 'product' && <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>核心卖点与配置</th>
            <th>层级</th>
            {track.brands.map(brand => <th key={brand.id}>{brand.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {track.features.map(feature => <tr key={feature.id}>
            <th scope="row">{feature.name}</th>
            <td><span className={feature.tier === 'differentiator' ? 'tier-chip diff' : 'tier-chip base'}>
              {feature.tier === 'differentiator' ? '溢价差异' : '门槛标配'}
            </span></td>
            {track.brands.map(brand => {
              const level = brand.featureScores[feature.id] ?? 'parity';
              const meta = FEATURE_META[level];
              return <td key={brand.id}><span className={'feat-chip ' + meta.cls}>{meta.text}</span></td>;
            })}
          </tr>)}
        </tbody>
      </table>
    </div>}

    {tab === 'barriers' && <div className="barriers-view">
      <div className="barriers-head">
        <span>对照对象：<strong>自身品牌</strong> vs <strong>{focusedBrand.brand.name}</strong>（{focusedBrand.brand.shortTag}）</span>
        <span className="mono">壁垒均分 {analysis.self.barrierAverage} vs {focusedBrand.barrierAverage}</span>
      </div>
      <div className="barrier-list">
        {barrierKeys.map(key => {
          const selfVal = analysis.self.brand.barriers[key];
          const rivalVal = focusedBrand.brand.barriers[key];
          const delta = selfVal - rivalVal;
          return <div key={key} className="barrier-row">
            <div className="barrier-label">
              <strong>{BARRIER_LABELS[key]}</strong>
              <span className={delta >= 0 ? 'delta pos mono' : 'delta neg mono'}>
                {delta >= 0 ? '+' : ''}{delta}
              </span>
            </div>
            <div className="barrier-bars">
              <div className="dual-bar">
                <span>自身</span>
                <div className="track"><i className="bar-self" style={{ width: `${selfVal}%` }} /></div>
                <strong className="mono">{selfVal}</strong>
              </div>
              <div className="dual-bar">
                <span>{focusedBrand.brand.name}</span>
                <div className="track"><i className="bar-blue" style={{ width: `${rivalVal}%` }} /></div>
                <strong className="mono">{rivalVal}</strong>
              </div>
            </div>
          </div>;
        })}
      </div>
    </div>}

    {tab === 'share' && <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>品牌</th>
            <th>定位</th>
            <th>市场份额</th>
            <th>近两季变动</th>
            <th>均价</th>
            <th>综合竞争力</th>
          </tr>
        </thead>
        <tbody>
          {[...evaluated].sort((a, b) => b.brand.marketShare - a.brand.marketShare).map(item => <tr key={item.brand.id}
            className={item.brand.role === 'self' ? 'row-whitespace' : ''}>
            <th scope="row">{item.brand.name}</th>
            <td>{item.brand.shortTag}</td>
            <td>
              <div className="share-bar-cell">
                <span className="sku-track"><i className={item.brand.role === 'self' ? 'bar-self' : 'bar-blue'}
                  style={{ width: `${Math.min(100, item.brand.marketShare * 3)}%` }} /></span>
                <span className="mono">{item.brand.marketShare.toFixed(1)}%</span>
              </div>
            </td>
            <td className={item.brand.shareTrend >= 0 ? 'delta pos mono' : 'delta neg mono'}>
              {item.brand.shareTrend >= 0 ? '+' : ''}{item.brand.shareTrend.toFixed(1)}pp
            </td>
            <td className="mono">¥{item.brand.avgPrice.toLocaleString('zh-CN')}</td>
            <td className="mono"><strong>{item.compositeScore.toFixed(1)}</strong></td>
          </tr>)}
        </tbody>
      </table>
    </div>}
  </section>;
}

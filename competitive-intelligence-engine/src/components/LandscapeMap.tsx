import { useState } from 'react';
import { VERDICT_LABELS } from '../types';
import type { EvaluatedBrand, StrategyAnalysis } from '../types';

const WIDTH = 680;
const HEIGHT = 390;
const PAD = { top: 28, right: 28, bottom: 44, left: 46 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;

const toX = (score: number) => PAD.left + (score / 100) * PLOT_W;
const toY = (score: number) => PAD.top + (1 - score / 100) * PLOT_H;
const radiusFor = (share: number) => Math.max(23, Math.min(34, 14 + Math.sqrt(share) * 3.5));

function bubbleStyle(role: EvaluatedBrand['brand']['role']) {
  switch (role) {
    case 'self':
      return { fill: 'rgba(0, 113, 227, 0.88)', stroke: '#0056b3', text: '#ffffff' };
    case 'premium':
    case 'balanced':
      return { fill: 'rgba(15, 122, 92, 0.8)', stroke: '#0b5d46', text: '#ffffff' };
    default:
      return { fill: 'rgba(116, 110, 152, 0.78)', stroke: '#554f75', text: '#ffffff' };
  }
}

export function LandscapeMap({
  analysis,
  focusedId,
  onFocus,
}: {
  analysis: StrategyAnalysis;
  focusedId: string;
  onFocus: (id: string) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { whitespaceBox, evaluated, controls } = analysis;
  const activeId = hoveredId ?? focusedId;
  const activeItem = evaluated.find(item => item.brand.id === activeId) ?? analysis.self;

  const wx = toX(whitespaceBox.xMin);
  const wy = toY(whitespaceBox.yMax);
  const ww = toX(whitespaceBox.xMax) - wx;
  const wh = toY(whitespaceBox.yMin) - wy;

  const tipLeftPct = 9.5;
  const tipTopPct = 14.5;

  const sorted = [...evaluated].sort((a, b) => {
    if (a.brand.role === 'self') return 1;
    if (b.brand.role === 'self') return -1;
    return b.brand.marketShare - a.brand.marketShare;
  });

  const proximityDisplay = activeItem.brand.role === 'self'
    ? `${analysis.nearestRival.distanceToSelf} · ${analysis.nearestRival.proximityLabel}`
    : `${activeItem.distanceToSelf} · ${activeItem.proximityLabel}`;

  return <section className="glass-panel map-card" aria-labelledby="map-title">
    <div className="panel-head">
      <div className="panel-title-row">
        <h2 id="map-title">竞争态势地图</h2>
        <span className="pill-subtle">产品力 × 品牌溢价</span>
      </div>
      <div className="map-legend" aria-label="图例">
        <span><i className="dot self" />自身旗舰</span>
        <span><i className="dot rival-blue" />头部 / 均衡阵营</span>
        <span><i className="dot rival-muted" />性价比 / 低价红海</span>
      </div>
    </div>

    <div className="map-stage">
      <svg className="map-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="竞争态势二维气泡图">
        <defs>
          <marker id="shift-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M1 1.5 L6.5 4 L1 6.5" fill="none" stroke="#d97706" strokeWidth="1.5" strokeLinecap="round" />
          </marker>
        </defs>

        <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} rx="10" className="plot-bg" />

        {[20, 40, 60, 80].map(tick => <g key={tick}>
          <line x1={toX(tick)} y1={PAD.top} x2={toX(tick)} y2={PAD.top + PLOT_H} className="grid-line" />
          <line x1={PAD.left} y1={toY(tick)} x2={PAD.left + PLOT_W} y2={toY(tick)} className="grid-line" />
          <text x={toX(tick)} y={PAD.top + PLOT_H + 17} textAnchor="middle" className="axis-tick">{tick}</text>
          <text x={PAD.left - 9} y={toY(tick) + 4} textAnchor="end" className="axis-tick">{tick}</text>
        </g>)}

        <line x1={toX(50)} y1={PAD.top} x2={toX(50)} y2={PAD.top + PLOT_H} className="mid-line" />
        <line x1={PAD.left} y1={toY(50)} x2={PAD.left + PLOT_W} y2={toY(50)} className="mid-line" />

        <rect x={wx} y={wy} width={ww} height={wh} rx="10" className="whitespace-zone" />
        <g transform={`translate(${wx + ww - 10}, ${wy + wh - 10})`}>
          <rect x="-112" y="-22" width="112" height="22" rx="6" className="whitespace-tag-bg" />
          <text x="-56" y="-7" textAnchor="middle" className="whitespace-tag-text">{whitespaceBox.label}</text>
        </g>

        <text x={PAD.left + 10} y={PAD.top + 18} className="axis-caption">品牌溢价力 ↑</text>
        <text x={PAD.left + PLOT_W - 8} y={PAD.top + PLOT_H - 10} textAnchor="end" className="axis-caption">产品硬实力 →</text>

        {controls.shockEnabled && sorted.map(item => {
          const moved = Math.hypot(item.productScore - item.baseProductScore, item.premiumScore - item.basePremiumScore) > 0.5;
          if (!moved) return null;
          const x1 = toX(item.baseProductScore);
          const y1 = toY(item.basePremiumScore);
          const x2 = toX(item.productScore);
          const y2 = toY(item.premiumScore);
          return <g key={item.brand.id + '-shift'}>
            <circle cx={x1} cy={y1} r="4" fill="#d97706" opacity="0.5" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d97706" strokeWidth="1.8" strokeDasharray="3 3" markerEnd="url(#shift-arrow)" />
          </g>;
        })}

        {sorted.map(item => {
          const cx = toX(item.productScore);
          const cy = toY(item.premiumScore);
          const r = radiusFor(item.brand.marketShare);
          const style = bubbleStyle(item.brand.role);
          const isActive = activeId === item.brand.id;
          const label = item.brand.bubbleLabel || item.brand.name;
          return <g
            key={item.brand.id}
            className={isActive ? 'bubble-group active' : 'bubble-group'}
            role="button"
            tabIndex={0}
            aria-label={`${item.brand.name}，产品力 ${item.productScore}，品牌溢价 ${item.premiumScore}，份额 ${item.brand.marketShare}%`}
            onClick={() => onFocus(item.brand.id)}
            onMouseEnter={() => setHoveredId(item.brand.id)}
            onMouseLeave={() => setHoveredId(null)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onFocus(item.brand.id);
              }
            }}
          >
            {isActive && <circle cx={cx} cy={cy} r={r + 5.5} className="bubble-halo" stroke={style.stroke} />}
            <circle cx={cx} cy={cy} r={r} fill={style.fill} stroke={style.stroke} strokeWidth={isActive ? 2 : 1.2} />
            <text x={cx} y={cy - 2} textAnchor="middle" fill={style.text} className="bubble-name">{label}</text>
            <text x={cx} y={cy + 12} textAnchor="middle" fill={style.text} className="bubble-share">{item.brand.marketShare.toFixed(1)}%</text>
          </g>;
        })}
      </svg>

      <div
        className="glass-tooltip"
        style={{ left: `${tipLeftPct}%`, top: `${tipTopPct}%` }}
        aria-live="polite"
      >
        <div className="tooltip-top">
          <strong>{activeItem.brand.name}</strong>
          <span className={'verdict-chip ' + activeItem.verdict}>{VERDICT_LABELS[activeItem.verdict]}</span>
        </div>
        <dl className="tooltip-metrics">
          <div><dt>产品 / 溢价</dt><dd>{activeItem.productScore} / {activeItem.premiumScore}</dd></div>
          <div><dt>均价参考</dt><dd>¥{activeItem.brand.avgPrice.toLocaleString('zh-CN')}</dd></div>
          <div><dt>贴身抢客度</dt><dd>{proximityDisplay}</dd></div>
        </dl>
      </div>
    </div>

    <div className="map-foot">
      <span>圆圈面积反映市场份额 · 点击切换对应打法建议</span>
      <span className="mono">自身坐标 ({analysis.self.productScore.toFixed(1)}, {analysis.self.premiumScore.toFixed(1)})</span>
    </div>
  </section>;
}

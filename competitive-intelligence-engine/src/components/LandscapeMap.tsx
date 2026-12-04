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
const radiusFor = (share: number) => Math.max(18, Math.min(44, 11 + Math.sqrt(share) * 5.6));

function bubbleStyle(role: EvaluatedBrand['brand']['role']) {
  switch (role) {
    case 'self':
      return { fill: 'rgba(15, 122, 92, 0.84)', stroke: '#0b5d46', text: '#ffffff' };
    case 'premium':
    case 'balanced':
      return { fill: 'rgba(75, 116, 168, 0.78)', stroke: '#3a5d8a', text: '#ffffff' };
    default:
      return { fill: 'rgba(125, 118, 158, 0.76)', stroke: '#605980', text: '#ffffff' };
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

  // 固定停靠在地图左上空闲象限（高溢价低产品力区通常留白），彻底避免遮挡任意气泡与差异化空间标签
  const tipLeftPct = 9.5;
  const tipTopPct = 14.5;

  // 按气泡从大到小绘制，小气泡和自身品牌压在最上层，防遮挡
  const sorted = [...evaluated].sort((a, b) => {
    if (a.brand.role === 'self') return 1;
    if (b.brand.role === 'self') return -1;
    return b.brand.marketShare - a.brand.marketShare;
  });

  return <section className="glass-panel map-card" aria-labelledby="map-title">
    <div className="panel-head">
      <div className="panel-title-row">
        <h2 id="map-title">竞争态势地图</h2>
        <span className="pill-subtle">2D 战略坐标</span>
      </div>
      <div className="map-legend" aria-label="图例">
        <span><i className="dot self" />自身品牌</span>
        <span><i className="dot rival-blue" />头部 / 均衡</span>
        <span><i className="dot rival-muted" />性价比 / 价格战</span>
      </div>
    </div>

    <div className="map-stage">
      <svg className="map-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="竞争态势二维气泡图">
        <defs>
          <marker id="shift-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M1 1.5 L6.5 4 L1 6.5" fill="none" stroke="#b26e16" strokeWidth="1.4" strokeLinecap="round" />
          </marker>
        </defs>

        <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} rx="10" className="plot-bg" />

        {[20, 40, 60, 80].map(tick => <g key={tick}>
          <line x1={toX(tick)} y1={PAD.top} x2={toX(tick)} y2={PAD.top + PLOT_H} className="grid-line" />
          <line x1={PAD.left} y1={toY(tick)} x2={PAD.left + PLOT_W} y2={toY(tick)} className="grid-line" />
          <text x={toX(tick)} y={PAD.top + PLOT_H + 17} textAnchor="middle" className="axis-tick">{tick}</text>
          <text x={PAD.left - 9} y={toY(tick) + 4} textAnchor="end" className="axis-tick">{tick}</text>
        </g>)}

        {/* 50 中轴十字线 */}
        <line x1={toX(50)} y1={PAD.top} x2={toX(50)} y2={PAD.top + PLOT_H} className="mid-line" />
        <line x1={PAD.left} y1={toY(50)} x2={PAD.left + PLOT_W} y2={toY(50)} className="mid-line" />

        {/* 潜在差异化空间象限 */}
        <rect x={wx} y={wy} width={ww} height={wh} rx="10" className="whitespace-zone" />
        <g transform={`translate(${wx + ww - 10}, ${wy + wh - 10})`}>
          <rect x="-112" y="-22" width="112" height="22" rx="6" className="whitespace-tag-bg" />
          <text x="-56" y="-7" textAnchor="middle" className="whitespace-tag-text">{whitespaceBox.label}</text>
        </g>

        {/* 轴标题 */}
        <text x={PAD.left + 10} y={PAD.top + 18} className="axis-caption">品牌溢价能力 ↑</text>
        <text x={PAD.left + PLOT_W - 8} y={PAD.top + PLOT_H - 10} textAnchor="end" className="axis-caption">产品竞争力 →</text>

        {/* 竞品冲击位移箭头 */}
        {controls.shockEnabled && sorted.map(item => {
          const moved = Math.hypot(item.productScore - item.baseProductScore, item.premiumScore - item.basePremiumScore) > 0.5;
          if (!moved) return null;
          const x1 = toX(item.baseProductScore);
          const y1 = toY(item.basePremiumScore);
          const x2 = toX(item.productScore);
          const y2 = toY(item.premiumScore);
          return <g key={item.brand.id + '-shift'}>
            <circle cx={x1} cy={y1} r="4" fill="#b26e16" opacity="0.45" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#b26e16" strokeWidth="1.6" strokeDasharray="3 3" markerEnd="url(#shift-arrow)" />
          </g>;
        })}

        {/* 严格圆形比例气泡 */}
        {sorted.map(item => {
          const cx = toX(item.productScore);
          const cy = toY(item.premiumScore);
          const r = radiusFor(item.brand.marketShare);
          const style = bubbleStyle(item.brand.role);
          const isActive = activeId === item.brand.id;
          return <g
            key={item.brand.id}
            className={isActive ? 'bubble-group active' : 'bubble-group'}
            role="button"
            tabIndex={0}
            aria-label={`${item.brand.name}，产品竞争力 ${item.productScore}，品牌溢价 ${item.premiumScore}，份额 ${item.brand.marketShare}%`}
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
            <text x={cx} y={cy - 2} textAnchor="middle" fill={style.text} className="bubble-name">{item.brand.name}</text>
            <text x={cx} y={cy + 12} textAnchor="middle" fill={style.text} className="bubble-share">{item.brand.marketShare.toFixed(1)}%</text>
          </g>;
        })}
      </svg>

      {/* 自适应边界苹果毛玻璃悬浮信息卡 */}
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
          <div><dt>坐标</dt><dd>X {activeItem.productScore} · Y {activeItem.premiumScore}</dd></div>
          <div><dt>综合竞争力</dt><dd>{activeItem.compositeScore}</dd></div>
          <div><dt>{activeItem.brand.role === 'self' ? '最近竞品距' : '距自身品牌'}</dt>
            <dd>{activeItem.brand.role === 'self' ? analysis.nearestRival.distanceToSelf : activeItem.distanceToSelf}</dd></div>
        </dl>
      </div>
    </div>

    <div className="map-foot">
      <span>气泡面积反映市场份额 · 点击气泡切换聚焦分析</span>
      <span className="mono">自身坐标 ({analysis.self.productScore.toFixed(1)}, {analysis.self.premiumScore.toFixed(1)})</span>
    </div>
  </section>;
}

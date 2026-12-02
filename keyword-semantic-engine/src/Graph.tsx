import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { DIMENSIONS } from './types';
import type { Dimension, Match, Sku } from './types';
import { Icon } from './Icon';

const mid = { x: 380, y: 224 };
const ANGLES = [-2.44, -1.22, -.12, .98, 2.33];
const point = (angle: number, rx: number, ry: number) => ({ x: mid.x + Math.cos(angle) * rx, y: mid.y + Math.sin(angle) * ry });
const shorten = (text: string, length: number) => Array.from(text).length > length ? Array.from(text).slice(0, length).join('') + '…' : text;

export function Graph({ rows, sku, selected, onSelect }: { rows: Match[]; sku: Sku; selected: string | null;
  onSelect: (key: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef<{ x: number; y: number; panX: number; panY: number; scale: number } | null>(null);
  function beginDrag(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType === 'touch' || event.button !== 0 || (event.target instanceof Element && event.target.closest('.graph-node'))) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    dragging.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y, scale: Math.min(bounds.width / 760, bounds.height / 448) };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const start = dragging.current;
    if (!start) return;
    const clamp = (value: number) => Math.max(-275, Math.min(275, value));
    setPan({ x: clamp(start.panX + (event.clientX - start.x) / start.scale),
      y: clamp(start.panY + (event.clientY - start.y) / start.scale) });
  }
  const visible = rows.slice(0, 12);
  const groups: Record<Dimension, Match[]> = { scene: [], price: [], brand: [], spec: [], intent: [] };
  for (const row of visible) {
    const options = row.status === 'core' ? row.dimensions.filter(hit => hit.status === 'match' && hit.term)
      .map(hit => hit.dimension) : [];
    const sector = [...options].sort((a, b) => groups[a].length - groups[b].length)[0] ?? row.primary;
    groups[sector].push(row);
  }
  const clusters = DIMENSIONS.map((dimension, index) => {
    const angle = ANGLES[index];
    const items = groups[dimension.key];
    return {
      ...dimension,
      hub: point(angle, 134, 96),
      points: items.map((row, i) => {
        const offset = (i - (items.length - 1) / 2) * Math.min(.38, 1.1 / Math.max(1, items.length - 1));
        return { row, ...point(angle + offset, 242 + (i % 2) * 38, 151 + (i % 2) * 34) };
      }),
    };
  });
  const selectedPoint = clusters.flatMap(cluster => cluster.points).find(node => node.row.key === selected);
  const labelBoxes: { left: number; right: number; y: number }[] = [];
  const placeLabel = (x: number, y: number, text: string) => {
    const rightSide = x < 112 || (x >= mid.x && x < 618);
    const xText = x + (rightSide ? 10 : -10);
    const width = [...text].reduce((n, char) => n + (/[^\x00-\x7F]/.test(char) ? 11 : 6.3), 0);
    const box = { left: rightSide ? xText : xText - width, right: rightSide ? xText + width : xText, y: y + 4 };
    while (labelBoxes.some(prior => box.left < prior.right + 3 && prior.left < box.right + 3 && Math.abs(prior.y - box.y) < 13)) {
      box.y += 13;
    }
    labelBoxes.push(box);
    return { xText, yText: box.y, rightSide };
  };
  return <div className="network">
    <div className="network-label"><span className="live-dot" />{visible.length} 个关键词节点</div>
    <div className="zoom-tools" aria-label="关系图缩放">
      <button className="icon-button" aria-label="放大关系图" disabled={zoom >= 1.5} onClick={() => setZoom(v => Math.min(1.5, v + .15))}><Icon name="plus" /></button>
      <button className="icon-button" aria-label="缩小关系图" disabled={zoom <= .7} onClick={() => setZoom(v => Math.max(.7, v - .15))}><Icon name="minus" /></button>
      <button className="icon-button" aria-label="重置缩放" disabled={zoom === 1 && pan.x === 0 && pan.y === 0} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><Icon name="reset" /></button>
    </div>
    <svg className="graph-svg" viewBox="0 0 760 448" aria-label="SKU 与五维匹配关键词的关系图"
      onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={() => { dragging.current = null; }}
      onPointerCancel={() => { dragging.current = null; }}>
      <g transform={'translate(' + (mid.x + pan.x) + ' ' + (mid.y + pan.y) + ') scale(' + zoom + ') translate(-' + mid.x + ' -' + mid.y + ')'}>
        <ellipse cx={mid.x} cy={mid.y} rx="214" ry="153" className="chart-ring" />
        <ellipse cx={mid.x} cy={mid.y} rx="136" ry="97" className="chart-ring" />
        {selectedPoint?.row.dimensions.filter(item => item.status === 'match' && item.term).map(item => {
          const cluster = clusters.find(value => value.key === item.dimension)!;
          if (cluster.points.includes(selectedPoint)) return null;
          return <line key={item.dimension} x1={selectedPoint.x} y1={selectedPoint.y} x2={cluster.hub.x} y2={cluster.hub.y}
            stroke={cluster.color} strokeOpacity=".35" strokeDasharray="3 6" />;
        })}
        {clusters.map(cluster => <g key={cluster.key} opacity={cluster.points.length ? 1 : .48}>
          <line x1={mid.x} y1={mid.y} x2={cluster.hub.x} y2={cluster.hub.y} stroke={cluster.color} strokeOpacity=".33" />
          {cluster.points.map(node => <path key={node.row.key} fill="none" stroke={cluster.color}
            strokeOpacity={selected === node.row.key ? .9 : .36} strokeWidth={selected === node.row.key ? 2 : 1}
            d={`M${cluster.hub.x} ${cluster.hub.y} Q${(cluster.hub.x + node.x) / 2 + 13} ${(cluster.hub.y + node.y) / 2 + 10} ${node.x} ${node.y}`} />)}
          <g textAnchor="middle">
            <rect x={cluster.hub.x - 40} y={cluster.hub.y - 11} width="80" height="22" rx="5" fill={cluster.color} fillOpacity=".13" stroke={cluster.color} strokeOpacity=".36" />
            <text x={cluster.hub.x} y={cluster.hub.y + 4} fill={cluster.color} className="dimension-label">{cluster.label}</text>
          </g>
        </g>)}
        <circle cx={mid.x} cy={mid.y} r="25" className="sku-ring" />
        <circle cx={mid.x} cy={mid.y} r="17" fill="#1f3935" stroke="#a8d6b3" />
        <text x={mid.x} y={mid.y + 4} fill="#d5efdd" textAnchor="middle" className="center-label">SKU</text>
        <text x={mid.x} y={mid.y + 44} textAnchor="middle" className="sku-name">{shorten(sku.title, 21)}</text>
        {clusters.flatMap(cluster => cluster.points.map(node => {
          const isActive = selected === node.row.key;
          const text = shorten(node.row.keyword, 10);
          const label = placeLabel(node.x, node.y, text);
          return <g key={node.row.key} className={isActive ? 'graph-node active-node' : 'graph-node'} role="button" tabIndex={0}
            aria-label={'查看 ' + node.row.keyword} aria-pressed={isActive}
            onClick={() => onSelect(node.row.key)} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(node.row.key); }
            }}>
            <title>{node.row.keyword}</title>
            <circle cx={node.x} cy={node.y} r="14" fill="transparent" />
            {isActive && <circle cx={node.x} cy={node.y} r="10" fill="none" stroke={cluster.color} strokeOpacity=".55" />}
            <circle cx={node.x} cy={node.y} r={isActive ? 5.7 : 4.3} fill={cluster.color} />
            <text x={label.xText} y={label.yText} textAnchor={label.rightSide ? 'start' : 'end'}
              className="keyword-label">{text}</text>
          </g>;
        }))}
      </g>
    </svg>
    <div className="graph-foot"><span>连线表示匹配证据</span><span>{visible.length < rows.length ? '更多关键词见匹配清单' : '拖动画布 · 点选节点看依据'}</span></div>
  </div>;
}

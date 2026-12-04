import { useEffect, useRef, useState } from 'react';
import { buildSnapshotCounterMove } from '../data/countermove-snapshots';
import type { CounterMoveResponse, CounterMoveScenario, StrategyAnalysis } from '../types';

type Health = 'checking' | 'ready' | 'unconfigured' | 'static';

const MOVE_LABELS: Record<CounterMoveScenario['moveType'], string> = {
  price_cut: '主力价位降价',
  new_launch: '空白带新品突袭',
  traffic_blitz: '大促站内流量爆破',
};

export function CounterMoveDialog({
  analysis,
  currentPlan,
  onClose,
  onApply,
}: {
  analysis: StrategyAnalysis;
  currentPlan: CounterMoveResponse | null;
  onClose: () => void;
  onApply: (plan: CounterMoveResponse) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController | null>(null);
  const rivals = analysis.track.brands.filter(b => b.role !== 'self');
  const [health, setHealth] = useState<Health>('checking');
  const [modelName, setModelName] = useState('gemini-4-hydrogen');
  const [rivalName, setRivalName] = useState(rivals.find(r => r.id === analysis.controls.shockBrandId)?.name ?? rivals[0]?.name ?? '品牌 B');
  const [moveType, setMoveType] = useState<CounterMoveScenario['moveType']>('price_cut');
  const [intensityPct, setIntensityPct] = useState(analysis.controls.shockPriceCutPct || 8);
  const [customNote, setCustomNote] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CounterMoveResponse | null>(currentPlan);

  const endpoint = new URL('./api/countermove', document.baseURI).href;

  useEffect(() => {
    dialog.current?.showModal();
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      setHealth('static');
      return;
    }
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async res => {
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
        setHealth('static');
        return;
      }
      const data = await res.json() as { configured?: boolean; model?: string };
      if (data.model) setModelName(data.model);
      setHealth(data.configured ? 'ready' : 'unconfigured');
    }).catch(() => {
      if (!controller.signal.aborted) setHealth('static');
    });
    return () => {
      controller.abort();
      abort.current?.abort();
    };
  }, [endpoint]);

  async function runGemini() {
    if (health !== 'ready' || running) return;
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          trackName: analysis.track.name,
          rivalName,
          moveType,
          intensityPct,
          customNote,
          allowedBrands: analysis.track.brands.map(b => b.name),
          allowedBands: analysis.track.priceBands,
          summary: {
            selfCoords: { x: analysis.self.productScore, y: analysis.self.premiumScore },
            opportunityBand: analysis.opportunityBand.band,
            redOceanBand: analysis.redOceanBand.band,
            nearestRival: { name: analysis.nearestRival.brand.name, distance: analysis.nearestRival.distanceToSelf },
          },
        }),
        signal: controller.signal,
      });
      const data = await response.json() as CounterMoveResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Gemini 反制推演未完成。');
      setResult(data);
    } catch (failure) {
      if (!controller.signal.aborted) {
        const msg = failure instanceof Error ? failure.message : '';
        setError(/[\u4e00-\u9fff]/.test(msg) ? msg : '本机 Gemini 服务连接中断，请重试。');
      }
    } finally {
      abort.current = null;
      if (!controller.signal.aborted) setRunning(false);
    }
  }

  function loadSnapshot() {
    setError('');
    setResult(buildSnapshotCounterMove(analysis, { rivalName, moveType, intensityPct, customNote }));
  }

  return <dialog ref={dialog} className="glass-modal" aria-labelledby="cm-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-head">
      <div>
        <h2 id="cm-title">Gemini 竞品反制推演</h2>
        <p>模型坐标锚定 · 实体边界防幻觉校验 · 京东 7 天应对 + 品牌季度调向</p>
      </div>
      <button className="btn-ghost" onClick={onClose}>关闭</button>
    </div>

    <div className="modal-body">
      <p className={health === 'ready' ? 'status-banner ready' : 'status-banner'} role="status">
        {health === 'checking' && '正在检查本机 Gemini 服务…'}
        {health === 'ready' && `已连接本机 Gemini（${modelName}），可基于当前赛道坐标实时推演。`}
        {health === 'unconfigured' && '本机未配置 GEMINI_API_KEY（见 .env.example），可载入 Gemini 预录推演快照。'}
        {health === 'static' && '线上静态演示无后端密钥，可载入 Gemini 预录推演快照体验完整反制方案。'}
      </p>

      <div className="cm-form">
        <label>
          <span>发起冲击的竞品</span>
          <select value={rivalName} onChange={e => setRivalName(e.target.value)}>
            {rivals.map(r => <option key={r.id} value={r.name}>{r.name}（{r.shortTag}）</option>)}
          </select>
        </label>
        <label>
          <span>竞品动作类型</span>
          <select value={moveType} onChange={e => setMoveType(e.target.value as CounterMoveScenario['moveType'])}>
            {Object.entries(MOVE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label>
          <span>冲击强度（{moveType === 'price_cut' ? '降价 %' : '增幅 %'}）</span>
          <input type="number" min={1} max={30} value={intensityPct}
            onChange={e => setIntensityPct(Math.max(1, Math.min(30, Number(e.target.value) || 8)))} />
        </label>
        <label className="span-full">
          <span>补充情报（可选）</span>
          <input type="text" maxLength={160} placeholder="例如：对手重点加码京准通首页资源位，且附赠 2 年延保"
            value={customNote} onChange={e => setCustomNote(e.target.value)} />
        </label>
      </div>

      <div className="modal-toolbar">
        <button className="btn-primary" disabled={health !== 'ready' || running} onClick={() => void runGemini()}>
          {running ? 'Gemini 推演中…' : '调用 Gemini 实时推演'}
        </button>
        <button className="btn-secondary" disabled={running} onClick={loadSnapshot}>
          载入 Gemini 预录推演
        </button>
      </div>

      {error && <p className="error-text" role="alert">{error}</p>}

      {result && <div className="cm-result">
        <div className="cm-result-head">
          <strong>{result.headline}</strong>
          <span className="mono">{result.model} · {result.source === 'ai-live' ? '实时' : '预录快照'}</span>
        </div>
        {result.rejectedCount > 0 && <div className="guard-banner">
          实体边界护栏已自动拦截 {result.rejectedCount} 条越界建议：{result.rejectedReasons.join('；')}
        </div>}
        <div className="cm-columns">
          <div>
            <h4>京东平台 7 天应对</h4>
            {result.jdPlaybook.map(card => <article key={card.title} className="action-card">
              <div className="action-top"><h5>{card.title}</h5><span className="anchor-pill mono">{card.metricAnchor}</span></div>
              <p>{card.detail}</p>
            </article>)}
          </div>
          <div>
            <h4>品牌维度季度调向</h4>
            {result.brandPlaybook.map(card => <article key={card.title} className="action-card">
              <div className="action-top"><h5>{card.title}</h5><span className="anchor-pill mono">{card.metricAnchor}</span></div>
              <p>{card.detail}</p>
            </article>)}
          </div>
        </div>
        <p className="guardrail-foot">{result.guardrailNote}</p>
      </div>}
    </div>

    <div className="modal-foot">
      <button className="btn-secondary" onClick={onClose}>关闭</button>
      {result && <button className="btn-primary" onClick={() => { onApply(result); onClose(); }}>同步至右侧战略栏</button>}
    </div>
  </dialog>;
}

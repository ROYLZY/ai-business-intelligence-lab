import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { MAX_LOOKUP_SKUS, parseSkuInput, splitSkuField } from './sku-lookup';
import type { SkuLookupResponse } from './sku-lookup';
import type { Sku } from './types';

type Status = 'checking' | 'ready' | 'unconfigured' | 'static';

export function SkuLookupDialog({ existing, onClose, onApply }: {
  existing: Sku[]; onClose: () => void; onApply: (records: Sku[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [health, setHealth] = useState<Status>('checking');
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SkuLookupResponse | null>(null);
  const parsed = parseSkuInput(text);
  const endpoint = new URL('./api/sku-lookup', document.baseURI).href;

  useEffect(() => {
    dialog.current?.showModal();
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      setHealth('static');
      return;
    }
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        setHealth('static'); return;
      }
      const status = await response.json() as { configured?: boolean };
      setHealth(status.configured ? 'ready' : 'unconfigured');
    }).catch(() => { if (!controller.signal.aborted) setHealth('static'); });
    return () => { controller.abort(); active.current?.abort(); };
  }, [endpoint]);

  function update(index: number, patch: Partial<Sku>) {
    setResult(value => value && ({
      ...value, records: value.records.map((sku, position) => position === index ? { ...sku, ...patch } : sku),
    }));
  }

  async function query() {
    if (health !== 'ready' || running || parsed.invalid.length || !parsed.ids.length ||
      parsed.ids.length > MAX_LOOKUP_SKUS) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    setResult(null);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: parsed.ids }),
        signal: controller.signal,
      });
      const value = await response.json() as SkuLookupResponse & { error?: string };
      if (!response.ok) throw new Error(value.error || '京准通查询未完成。');
      if (!Array.isArray(value.records) || !Array.isArray(value.unresolved)) throw new Error('查询返回格式异常。');
      const previous = new Map(existing.map(sku => [sku.id, sku]));
      setResult({ ...value, records: value.records.map(sku => {
        const match = previous.get(sku.id);
        return { ...(match ?? sku), id: sku.id, title: sku.title };
      }) });
    } catch (failure) {
      if (!controller.signal.aborted) {
        const reason = failure instanceof Error ? failure.message : '';
        setError(/[\u4e00-\u9fff]/.test(reason) ? reason : '查询服务连接中断，请重试。');
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setRunning(false);
    }
  }

  const canQuery = health === 'ready' && !running && parsed.ids.length > 0 &&
    parsed.ids.length <= MAX_LOOKUP_SKUS && parsed.invalid.length === 0;

  return <dialog ref={dialog} className="modal sku-lookup" aria-labelledby="lookup-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-head">
      <div><h2 id="lookup-title">输入 SKU 查商品</h2><p>查询来源 · 京准通开放平台</p></div>
      <button className="icon-button" aria-label="关闭 SKU 查询" onClick={onClose}><Icon name="close" /></button>
    </div>
    <div className="modal-content lookup-content">
      <div className={health === 'ready' ? 'lookup-state ready' : 'lookup-state'} role="status">
        {health === 'checking' && '正在检查本机查询服务…'}
        {health === 'ready' && '已配置查询服务。点击查询后检查京准通返回。'}
        {health === 'unconfigured' && '京准通 API 待授权配置。配置完成前，可继续上传 SKU 清单。'}
        {health === 'static' && '当前页面未连接本机 SKU 查询服务。可使用文件导入。'}
      </div>
      <form onSubmit={event => { event.preventDefault(); void query(); }}>
        <label className="lookup-input">SKU 编号
          <textarea rows={3} maxLength={2500} value={text} placeholder="每行一个 SKU，也支持逗号或空格分隔"
            disabled={running} onChange={event => { setText(event.currentTarget.value); setResult(null); setError(''); }} />
        </label>
        <div className="lookup-toolbar">
          <span>{parsed.ids.length} 个不同 SKU · 每次最多 {MAX_LOOKUP_SKUS} 个</span>
          <button className="button primary" disabled={!canQuery} type="submit">
            <Icon name="search" />{running ? '查询中…' : '查询京准通'}
          </button>
        </div>
      </form>
      {parsed.invalid.length > 0 && <p className="error" role="alert">请核对 SKU 编号：{parsed.invalid.slice(0, 4).join('、')}</p>}
      {parsed.ids.length > MAX_LOOKUP_SKUS && <p className="error" role="alert">请拆分为每批最多 {MAX_LOOKUP_SKUS} 个 SKU。</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {result && <div className="lookup-results">
        <p className="mapping-summary" role="status">查得 {result.records.length} 个 · 未返回 {result.unresolved.length} 个</p>
        {result.unresolved.length > 0 && <p className="lookup-missing">未返回编号 · {result.unresolved.join('、')}</p>}
        {result.records.length > 0 && <p className="muted">已查得商品名称。可补充已核实的价格、规格和场景。无法验证条件的关键词会标为待核验。</p>}
        {result.records.map((sku, index) => <details className="lookup-record" key={sku.id}>
          <summary><span>{sku.title}</span><small>{sku.id}</small></summary>
          <div className="mapping-grid lookup-fields">
            <label>品类<input value={sku.category} onChange={event => update(index, { category: event.target.value })} /></label>
            <label>品牌<input value={sku.brand} onChange={event => update(index, { brand: event.target.value })} /></label>
            <label>可售价格（元）<input type="number" min="0" step="any" value={sku.price ?? ''}
              onChange={event => { const amount = event.target.valueAsNumber; update(index, { price: Number.isFinite(amount) && amount >= 0 ? amount : null }); }} /></label>
            <label>配置与卖点<input defaultValue={sku.features.join('｜')} placeholder="多个用竖线分隔"
              onChange={event => update(index, { features: splitSkuField(event.target.value) })} /></label>
            <label>适用场景<input defaultValue={sku.scenes.join('｜')} onChange={event => update(index, { scenes: splitSkuField(event.target.value) })} /></label>
            <label>型号与同义名<input defaultValue={sku.aliases.join('｜')} onChange={event => update(index, { aliases: splitSkuField(event.target.value) })} /></label>
          </div>
        </details>)}
      </div>}
    </div>
    <div className="modal-actions">
      <button className="button" onClick={onClose}>关闭</button>
      <button className="button primary" disabled={!result?.records.length} onClick={() => {
        if (result?.records.length) onApply(result.records);
      }}>加入 SKU 清单</button>
    </div>
  </dialog>;
}

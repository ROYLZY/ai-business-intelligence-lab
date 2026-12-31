import { useEffect, useMemo, useRef, useState } from 'react';
import { AiLexiconDialog } from './AiLexiconDialog';
import { DEMO, TEMPLATES } from './demo';
import { Graph } from './Graph';
import { Icon } from './Icon';
import { MAX_SKUS, readSheets, saveCsv } from './import-data';
import { summarizeDiff } from './lexicon';
import { analyze, collectGapKeywords } from './semantics';
import { SkuLookupDialog } from './SkuLookupDialog';
import { DIMENSIONS, SLOTS, SLOT_NAMES, STATUS_LABELS } from './types';
import type { Analysis, Evidence, Inputs, LexiconPatch, Match, Sku, Slot, Status } from './types';
import { UploadDialog } from './UploadDialog';
import type { PendingUpload, SavedImport } from './UploadDialog';

const DEMO_BASE = analyze(DEMO);
const STATUS: Status[] = ['core', 'review', 'excluded'];
const money = (amount: number | null) => amount === null ? '价格待补' : '¥' + amount.toLocaleString('zh-CN');
const stateLabel = { match: '已匹配', review: '待核验', conflict: '有冲突', absent: '未表达' };

type DataMode = 'demo' | 'local';

function UploadCard({ slot, imported, mode, busy, onFile, onLookup }: {
  slot: Slot; imported?: SavedImport; mode: DataMode; busy: boolean;
  onFile: (slot: Slot, file: File) => void; onLookup: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const count = mode === 'local' ? imported?.summary.records.length : DEMO[slot].length;
  const subtitle = mode === 'demo' ? '创16 RTX Spark 实战案例' : imported?.name || '等待读入文件';
  return <section className="source-card">
    <div className="source-top">
      <div className="file-icon"><Icon name="file" size={18} /></div>
      <div className="source-name"><h3>{SLOT_NAMES[slot]}</h3>
        <p title={mode === 'local' ? imported?.name : undefined}>{subtitle}</p></div>
      {count !== undefined && <span className="source-count">{count}</span>}
    </div>
    {slot === 'sku' && <button className="quiet-button lookup-trigger" onClick={onLookup}>
      <Icon name="search" size={14} />输入 SKU 查询
    </button>}
    <div className="source-actions">
      <input ref={picker} type="file" accept=".xlsx,.csv,.tsv" aria-label={'上传' + SLOT_NAMES[slot]} hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onFile(slot, file);
        }} />
      <button className="quiet-button" disabled={busy} onClick={() => picker.current?.click()}>
        <Icon name="upload" size={14} />{busy ? '读取中' : imported && mode === 'local' ? '更换' : '上传'}
      </button>
      <button className="quiet-button" aria-label={'下载' + SLOT_NAMES[slot] + '模板'}
        onClick={() => saveCsv(SLOT_NAMES[slot] + '模板.csv', TEMPLATES[slot])}>模板</button>
    </div>
  </section>;
}

function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  return <div className="evidence">
    {evidence.slice(0, 5).map(item => <div className="observation" key={item.source + item.row + item.sheet + item.file}>
      <strong>{SLOT_NAMES[item.source]}</strong><span>{item.period || '周期未填'}</span>
      <small title={item.file}>{item.file} · {item.sheet} · 第 {item.row} 行</small>
      {(item.signal || item.clicks !== null || item.orders !== null) && <small>
        {item.signal && '热度/名次 ' + item.signal}
        {item.clicks !== null && ' 点击 ' + item.clicks}
        {item.orders !== null && ' · ' + (item.orderLabel || '原表订单字段') + ' ' + item.orders}
      </small>}
    </div>)}
    {evidence.length > 5 && <small className="muted">另有 {evidence.length - 5} 条来源记录。</small>}
  </div>;
}

function Inspector({ row }: { row: Match | undefined }) {
  return <aside className="panel inspector" aria-label="五维匹配依据">
    <div className="inspector-caption"><Icon name="layers" size={16} /><h2>匹配依据</h2></div>
    {row ? <>
      <div className="inspector-summary">
        <p className={'status-text ' + row.status}>{STATUS_LABELS[row.status]}</p>
        <h3>{row.keyword}</h3>
        <div className="score-line"><strong>{row.score}<span> / 100</span></strong><span>语义适配分</span></div>
        <p>{row.reason}</p>
        {row.aiCategoryTerms && row.aiCategoryTerms.length > 0 && <p className="ai-note">
          <span className="ai-badge">AI 词条</span>品类命中：{row.aiCategoryTerms.join('、')}
        </p>}
      </div>
      <div className="dimension-list">
        {row.dimensions.map(item => {
          const dimension = DIMENSIONS.find(entry => entry.key === item.dimension)!;
          return <div className="dimension" key={item.dimension}>
            <div className="dimension-heading"><span className="swatch" style={{ background: dimension.color }} /><strong>{dimension.label}</strong>
              {item.aiTerms && item.aiTerms.length > 0 && <span className="ai-badge" title={'已采纳 AI 补充词条：' + item.aiTerms.join('、')}>AI 词条</span>}
              <span className={'dimension-state ' + item.status}>{stateLabel[item.status]}</span><span className="fraction">{item.points}/{dimension.weight}</span></div>
            {item.term && <p className="dimension-term">{item.term}{item.aiTerms?.length ? `（${item.aiTerms.join('、')}）` : ''}</p>}
            <p>{item.reason}</p>
          </div>;
        })}
      </div>
      <div className="source-proof"><h3>原表证据 <span>{row.evidence.length} 条</span></h3>
        <EvidenceList evidence={row.evidence} /></div>
    </> : <p className="inspector-empty">选择一个关键词查看评分、限制条件和原表出处。</p>}
  </aside>;
}

function sourceLabel(row: Match) {
  const present = new Set(row.evidence.map(item => item.source));
  return present.size > 1 ? '双来源' : present.has('commerce') ? '商智' : '京准通';
}

function MatchList({ rows, active, select }: { rows: Match[]; active?: string; select: (key: string) => void }) {
  return <div className="match-table" tabIndex={0} aria-label="长尾关键词匹配清单"><table>
    <thead><tr><th>关键词</th><th>来源</th><th>适配分</th><th>状态</th></tr></thead>
    <tbody>{rows.map(row => <tr className={active === row.key ? 'selected' : ''} key={row.key}>
      <th><button className="keyword-button" aria-pressed={active === row.key} onClick={() => select(row.key)}>{row.keyword}</button></th>
      <td>{sourceLabel(row)}</td><td>{row.score}</td><td className={'status-text ' + row.status}>{STATUS_LABELS[row.status]}</td>
    </tr>)}</tbody>
  </table></div>;
}

function extractSpecBadge(sku: Sku): string {
  const m = sku.title.match(/(?:128GB|64GB|32GB|16GB|24GB)(?:\s*[+/／]?\s*(?:1TB|2TB|4TB|512GB))?/i);
  if (m) return m[0].replace(/[／]/g, '/').replace(/\s+/g, ' ').toUpperCase();
  if (sku.category) return sku.category;
  return '';
}

function summarizeOverlap(analysis: Analysis | null): { uniqueCore: number; overlapCore: number } | null {
  if (!analysis || analysis.bySku.length < 2) return null;
  const counts = new Map<string, number>();
  for (const skuRes of analysis.bySku) {
    for (const row of skuRes.rows.core) {
      counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
    }
  }
  let overlapCore = 0;
  for (const n of counts.values()) if (n > 1) overlapCore += 1;
  return { uniqueCore: counts.size, overlapCore };
}

function SkuRail({ items, active, result, onSelect }: { items: Sku[]; active: string | undefined;
  result: Analysis | null; onSelect: (id: string) => void }) {
  return <section className="sku-rail" aria-label="SKU 切换">
    <div className="rail-heading"><h2>SKU 清单</h2><span>{items.length} 项</span></div>
    {items.length > 0 ? <div className="sku-items">{items.map(sku => {
      const counts = result?.bySku.find(item => item.sku.id === sku.id)?.counts;
      const specBadge = extractSpecBadge(sku);
      return <button key={sku.id} className="sku-row" aria-pressed={active === sku.id} onClick={() => onSelect(sku.id)}>
        <span className="sku-square"><Icon name="grid" size={16} /></span>
        <span className="sku-copy">
          <strong title={sku.title}>{sku.title}</strong>
          <small className="sku-meta-row">
            {specBadge && <span className="sku-spec-pill">{specBadge}</span>}
            <span>{money(sku.price)}</span>
          </small>
        </span>
        {counts && <span className="sku-hit" title="核心推荐数">{counts.core}</span>}
      </button>;
    })}</div> : <p className="muted empty-rail">导入商品清单后可切换 SKU。</p>}
  </section>;
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('bi-lab-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [mode, setMode] = useState<DataMode>('demo');
  const [imports, setImports] = useState<Partial<Record<Slot, SavedImport>>>({});
  const [lookupOpen, setLookupOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [patch, setPatch] = useState<LexiconPatch | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [reading, setReading] = useState<Slot | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  const [running, setRunning] = useState(false);
  const [localBaseResult, setLocalBaseResult] = useState<Analysis | null>(null);
  const [localResult, setLocalResult] = useState<Analysis | null>(null);
  const [skuId, setSkuId] = useState('');
  const [status, setStatus] = useState<Status>('core');
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [selection, setSelection] = useState('');
  const [filter, setFilter] = useState('');
  const [top, setTop] = useState(10);
  const readId = useRef(0);
  const worker = useRef<Worker | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#070b14');
    try { localStorage.setItem('bi-lab-theme', theme); } catch { /* ignore */ }
  }, [theme]);

  const localSkus = (imports.sku?.summary.records ?? []) as Sku[];
  const ready = SLOTS.every(slot => (imports[slot]?.summary.records.length ?? 0) > 0);
  const currentInputs = useMemo<Inputs | null>(() => {
    if (mode === 'demo') return DEMO;
    if (!ready) return null;
    return {
      commerce: imports.commerce!.summary.records as Evidence[],
      ads: imports.ads!.summary.records as Evidence[],
      sku: imports.sku!.summary.records as Sku[],
    };
  }, [mode, ready, imports]);

  const baseAnalysis = mode === 'demo' ? DEMO_BASE : localBaseResult;
  const patchedBuiltIn = useMemo(() => {
    if (mode === 'local') return null;
    if (!patch?.entries.length) return baseAnalysis;
    return analyze(DEMO, patch);
  }, [mode, patch, baseAnalysis]);

  const analysis = mode === 'local' ? localResult : patchedBuiltIn;
  const diff = useMemo(() => (patch?.entries.length && baseAnalysis && analysis ? summarizeDiff(baseAnalysis, analysis) : null), [patch, baseAnalysis, analysis]);
  const baseOverlap = useMemo(() => summarizeOverlap(baseAnalysis), [baseAnalysis]);
  const curOverlap = useMemo(() => summarizeOverlap(analysis), [analysis]);
  const gapKeywords = useMemo(() => (currentInputs && baseAnalysis ? collectGapKeywords(currentInputs, baseAnalysis) : []), [currentInputs, baseAnalysis]);

  const skus = mode === 'local' ? localSkus : DEMO.sku;
  const activeSku = skus.find(item => item.id === skuId) ?? skus[0];
  const result = analysis?.bySku.find(item => item.sku.id === activeSku?.id);
  const resultsOfStatus = result?.rows[status] ?? [];
  const visible = resultsOfStatus.filter(row => !filter || row.keyword.toLowerCase().includes(filter.trim().toLowerCase())).slice(0, top);
  const current = visible.find(row => row.key === selection) ?? visible[0];

  async function chooseFile(slot: Slot, file: File) {
    const transaction = ++readId.current;
    setReading(slot);
    setNotice('正在读取 ' + file.name);
    setError(false);
    try {
      const sheets = await readSheets(file);
      if (transaction !== readId.current) return;
      setPending({ slot, name: file.name, sheets });
      setNotice('');
    } catch (failure) {
      if (transaction !== readId.current) return;
      const text = failure instanceof Error ? failure.message : '';
      setNotice(/[\u4e00-\u9fff]/.test(text) ? text : '文件无法读取，请检查格式或重新导出。');
      setError(true);
    } finally {
      if (transaction === readId.current) setReading(null);
    }
  }

  function confirm(slot: Slot, imported: SavedImport) {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
    setImports(inputs => ({ ...inputs, [slot]: imported }));
    setMode('local');
    setError(false);
    setLocalBaseResult(null);
    setLocalResult(null);
    setPending(null);
    setNotice('已导入 ' + SLOT_NAMES[slot] + ' · ' + imported.summary.records.length + ' 条有效记录。');
    setStatus('core');
    setSelection('');
    setFilter('');
  }

  function applyLookups(records: Sku[]) {
    const merged = new Map(localSkus.map(sku => [sku.id, sku]));
    records.forEach(sku => merged.set(sku.id, sku));
    if (merged.size > MAX_SKUS) {
      setLookupOpen(false);
      setNotice('SKU 清单上限为 ' + MAX_SKUS + ' 项。请按批次精简清单后再加入本次查询。');
      setError(true);
      return;
    }
    confirm('sku', { name: '京准通 SKU 查询及已导入清单', sheet: '查询结果',
      summary: { records: [...merged.values()], skipped: 0, duplicates: 0, issues: [], blocked: [] } });
    setSkuId(records[0].id);
    setLookupOpen(false);
  }

  function runMatch(overridePatch: LexiconPatch | null | undefined = patch) {
    if (!ready || worker.current) return;
    const input: Inputs = {
      commerce: imports.commerce!.summary.records as Evidence[],
      ads: imports.ads!.summary.records as Evidence[],
      sku: imports.sku!.summary.records as Sku[],
    };
    setRunning(true);
    setNotice('');
    setError(false);
    const next = new Worker(new URL('./match-worker.ts', import.meta.url), { type: 'module' });
    worker.current = next;
    const end = (data: { result?: Analysis; error?: string }) => {
      if (worker.current !== next) return;
      worker.current = null;
      next.terminate();
      setRunning(false);
      if (data.result) {
        if (!overridePatch?.entries.length) setLocalBaseResult(data.result);
        else if (!localBaseResult) setLocalBaseResult(analyze(input));
        setLocalResult(data.result);
        setStatus('core');
        setSelection('');
        setFilter('');
      } else {
        setNotice(data.error || '匹配未完成，请重试。');
        setError(true);
      }
    };
    next.onmessage = event => end(event.data);
    next.onerror = () => end({ error: '匹配线程未启动，请刷新页面重试。' });
    next.postMessage({ inputs: input, patch: overridePatch ?? null });
  }

  function handleApplyPatch(nextPatch: LexiconPatch | null) {
    setPatch(nextPatch);
    setSelection('');
    if (mode === 'local' && ready && localResult) {
      runMatch(nextPatch);
    }
  }

  function exportCore() {
    if (!analysis) return;
    const header = ['SKU ID', '商品名称', '排名', '核心长尾词', '适配分', '来源', '推荐理由',
      ...DIMENSIONS.map(dim => dim.label), '证据行', '数据类型', '规则版本'];
    const dataLabel = mode === 'demo' ? '创16 实战案例' : '本地上传';
    const versionLabel = patch?.entries.length ? '1.2-ai' : '1.2';
    const lines = analysis.bySku.flatMap(item => item.rows.core.slice(0, top).map((row, index) => [
      item.sku.id, item.sku.title, index + 1, row.keyword, row.score, sourceLabel(row), row.reason,
      ...row.dimensions.map(dim => [stateLabel[dim.status], dim.term, dim.aiTerms?.length ? 'AI:' + dim.aiTerms.join('/') : '', dim.reason].filter(Boolean).join('｜')),
      row.evidence.map(fact => SLOT_NAMES[fact.source] + ' ' + fact.file + '/' + fact.sheet + '/' + fact.row + '行' + (fact.period ? '/' + fact.period : '')).join('；'),
      dataLabel, versionLabel,
    ]));
    saveCsv('SKU-核心长尾词-Top' + top + '.csv', [header, ...lines]);
  }

  const hasCore = !!analysis?.bySku.some(item => item.counts.core > 0);
  const patchCount = patch?.entries.length ?? 0;

  return <div className="app">
    <div className="ambient-backdrop" aria-hidden="true">
      <span className="orb orb-blue" />
      <span className="orb orb-emerald" />
    </div>
    <header className="header"><div className="wrap header-inner">
      <div className="brand-group">
        <a className="back-pill" href="../../">← 作品集</a>
        <a className="brand" href="#" aria-label="关键词五维语义决策引擎首页">
          <img className="brand-logo" src="./favicon.svg" width="30" height="30" alt="" />
          <span className="brand-copy">
            <strong>关键词五维语义决策引擎</strong>
            <small>ROY LIU · 04 落词包</small>
          </span>
        </a>
      </div>
      <div className="header-right">
        <span className="header-status"><span className={mode === 'local' ? 'live-dot' : 'demo-dot'} />
          {mode === 'demo' ? '创16 实战案例' : '本地数据'}
        </span>
        <button type="button" className="button theme-btn"
          aria-pressed={theme === 'dark'}
          onClick={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? '深色玻璃' : '极光浅色'}
        </button>
      </div>
    </div></header>

    <main className="wrap">
      <section className="page-heading"><div>
        <h1>SKU 长尾词精准分流</h1>
      </div><div className="main-actions">
        <button className={patchCount ? 'button ai-trigger active' : 'button ai-trigger'} onClick={() => setAiOpen(true)}>
          <Icon name="spark" size={14} />AI 补词典{patchCount > 0 && <span className="badge-count">{patchCount}</span>}
        </button>
        <button className="button" disabled={!hasCore} onClick={exportCore} title={'导出全部 SKU 的核心词 Top ' + top}>
          <Icon name="download" />导出词包
        </button>
        <button className="button primary" disabled={mode !== 'local' || !ready || running} onClick={() => runMatch()}>
          {running ? '匹配中…' : '开始匹配'}<Icon name="arrow" />
        </button>
      </div></section>

      <div className="workbench">
        <aside className="panel input-rail">
          <div className="rail-heading"><h2>数据来源</h2><span>三张表</span></div>
          <div className="segmented source-switch" aria-label="数据模式">
            <button aria-pressed={mode === 'demo'} onClick={() => { setMode('demo'); setSkuId(''); setStatus('core'); setFilter(''); }}>创16 案例</button>
            <button aria-pressed={mode === 'local'} onClick={() => { setMode('local'); setSkuId(''); setStatus('core'); setFilter(''); }}>本地上传</button>
          </div>
          <div className="source-stack">{SLOTS.map(slot =>
            <UploadCard key={slot} slot={slot} imported={imports[slot]} mode={mode} busy={reading === slot} onFile={chooseFile} onLookup={() => setLookupOpen(true)} />)}</div>
          <p className="local-note">支持 XLSX、CSV、TSV。文件留在当前浏览器会话。</p>
          {notice && <p className={error ? 'upload-notice error' : 'upload-notice'} role={error ? 'alert' : 'status'}>{notice}</p>}
          <SkuRail items={skus} active={activeSku?.id} result={analysis} onSelect={id => {
            setSkuId(id); setStatus('core'); setSelection(''); setFilter('');
          }} />
        </aside>

        <section className="panel canvas" aria-label="关键词匹配工作台">
          <div className="canvas-head"><div className="sku-context">
            <h2>{activeSku?.title || '关键词关系图'}</h2>
            <p>{activeSku ? [activeSku.id, activeSku.category, money(activeSku.price)].filter(Boolean).join(' · ') : '上传三张表后开始匹配'}</p>
          </div>
          <div className="segmented view-switch" aria-label="查看方式">
            <button aria-pressed={view === 'graph'} onClick={() => { setView('graph'); setFilter(''); }}><Icon name="graph" size={15} />关系图</button>
            <button aria-pressed={view === 'list'} onClick={() => { setView('list'); setFilter(''); }}><Icon name="list" size={15} />匹配清单</button>
          </div></div>

          {result ? <>
            <div className="canvas-toolbar">
              <div className="result-tabs" aria-label="匹配状态">
                {STATUS.map(value => <button key={value} aria-pressed={status === value} onClick={() => {
                  setStatus(value); setSelection(''); setFilter('');
                }}>{STATUS_LABELS[value]} <span>{result.counts[value]}</span></button>)}
              </div>
              <label className="top-field" aria-label="每个 SKU 的结果数量"><span>Top</span>
                <select aria-label="每个 SKU 的结果数量" value={top} onChange={event => { setTop(Number(event.currentTarget.value)); setSelection(''); }}>
                  <option>10</option><option>20</option><option>30</option><option>50</option>
                </select>
              </label>
            </div>
            {patchCount > 0 && diff && <div className="ai-banner" role="status">
              <span className="ai-banner-text">
                <span className="ai-badge">AI 词典</span>
                已采纳 {patchCount} 条（{patch?.model}）· 当前视图核心 +{diff.addedCore} · 待核验 -{diff.resolvedReview}
                {baseOverlap && curOverlap && ` · 多 SKU 去重覆盖 ${baseOverlap.uniqueCore} → ${curOverlap.uniqueCore} 词 · 跨 SKU 重叠 ${baseOverlap.overlapCore} → ${curOverlap.overlapCore}`}
              </span>
              <span className="ai-banner-actions">
                <button className="quiet-button" onClick={() => setAiOpen(true)}>管理词典</button>
                <button className="quiet-button" onClick={() => handleApplyPatch(null)}>撤回</button>
              </span>
            </div>}
            {view === 'list' && <label className="search"><Icon name="search" /><input aria-label="搜索当前清单" placeholder="搜索当前清单" value={filter} onChange={event => setFilter(event.currentTarget.value)} /></label>}
            {visible.length ? view === 'graph'
              ? <Graph key={activeSku?.id} sku={result.sku} rows={visible} selected={current?.key ?? null} onSelect={setSelection} />
              : <MatchList rows={visible} active={current?.key} select={setSelection} />
              : <div className="empty-state"><Icon name="search" size={24} /><h3>当前没有{STATUS_LABELS[status]}词</h3>
                <p>可切换结果状态，或使用 AI 补词典识别专业工具与口语表达。</p>
                {status === 'core' && !patchCount && <button className="button" onClick={() => setAiOpen(true)}><Icon name="spark" size={14} />打开 AI 补词典</button>}
              </div>}
            <div className="canvas-foot">
              <div className="legend">{DIMENSIONS.map(dim => <span key={dim.key}><i style={{ background: dim.color }} />{dim.label}</span>)}</div>
              <div className="run-foot"><span>{analysis?.candidateCount} 条去重候选 · {analysis?.commonCount} 条双来源</span>
                {view === 'graph' && <button className="quiet-button" onClick={() => setView('list')}>查看{visible.length} 条清单 <Icon name="arrow" size={13} /></button>}</div>
            </div>
          </> : <div className="empty-state waiting"><Icon name="graph" size={32} /><h3>{running ? '正在匹配 SKU 和关键词' : '准备你的数据'}</h3>
            <p>{running ? '计算在本地运行，完成后会显示每个 SKU 的词包。' : '准备两份词表和 SKU 清单，再点击「开始匹配」。SKU 可输入编号查询或从文件导入。'}</p>
            {!running && <button className="button" onClick={() => { setMode('demo'); setSkuId(''); setStatus('core'); }}>体验创16 实战案例</button>}
          </div>}
        </section>
        <Inspector row={current} />
      </div>
      <details className="method"><summary>匹配规则与数据口径</summary>
        <p>先核对品类和型号，再按消费场景 20、价格敏感度 15、品牌偏好 15、配置需求 35、购买意向 15 评分。核心推荐要求有明确长尾限定、分数至少 60，且关键需求可由 SKU 资料承接。</p>
        <p>AI 语义词典遵循「AI 提议、规则裁决」：Gemini 仅从未识别原词中提取同义别名，经字面存在与实体边界反幻觉校验，再由人工勾选采纳后进入五维规则重算。</p>
        <p>明确品类、配置、品牌或价格冲突随原因列入排除。缺乏佐证归入待核验。两份表的同词合并为候选，源记录、日期和订单字段各自保留。词级投放数据仅用作历史线索。</p>
      </details>
      <footer className="site-footer">
        <span className="footer-brand">
          <img src="./favicon.svg" alt="" width={20} height={20} />
          <span>Roy Liu · 关键词五维语义决策引擎 · 创16 案例含脱敏商智/京准通双源词表，4 项互斥与越界负例测试 0 误入</span>
        </span>
        <a href="../../">返回作品集首页 ↗</a>
      </footer>
    </main>
    {lookupOpen && <SkuLookupDialog existing={localSkus} onClose={() => setLookupOpen(false)} onApply={applyLookups} />}
    {aiOpen && <AiLexiconDialog
      mode={mode}
      skus={skus}
      gapKeywords={gapKeywords}
      activePatch={patch}
      diff={diff}
      onClose={() => setAiOpen(false)}
      onApplyPatch={handleApplyPatch}
      onSwitchToDemo={() => { setMode('demo'); setSkuId(''); setStatus('core'); setSelection(''); setFilter(''); }}
    />}
    {pending && <UploadDialog key={pending.slot + pending.name} item={pending} cancel={() => setPending(null)} confirm={confirm} />}
  </div>;
}

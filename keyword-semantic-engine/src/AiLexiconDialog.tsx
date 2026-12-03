import { useEffect, useRef, useState } from 'react';
import { GEMINI_SNAPSHOT } from './ai-snapshot';
import { Icon } from './Icon';
import { mergePatchEntries, normalizePatch } from './lexicon';
import { LEXICON_DIMENSION_LABELS } from './types';
import type { AnalysisDiff, LexiconEntry, LexiconPatch, Sku } from './types';

type Health = 'checking' | 'ready' | 'unconfigured' | 'static';
type SuggestResponse = {
  model: string;
  generatedAt: string;
  proposals: LexiconEntry[];
  rejectedCount: number;
  rejectedReasons: string[];
  error?: string;
};

const SOURCE_LABELS: Record<LexiconEntry['source'], string> = {
  'ai-live': 'Gemini 实时',
  'ai-snapshot': '预录快照',
  manual: '导入补丁',
};

export function AiLexiconDialog({
  mode,
  skus,
  gapKeywords,
  activePatch,
  diff,
  onClose,
  onApplyPatch,
  onSwitchToColloquial,
}: {
  mode: 'demo' | 'colloquial' | 'local';
  skus: Sku[];
  gapKeywords: string[];
  activePatch: LexiconPatch | null;
  diff: AnalysisDiff | null;
  onClose: () => void;
  onApplyPatch: (patch: LexiconPatch | null) => void;
  onSwitchToColloquial: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [health, setHealth] = useState<Health>('checking');
  const [modelName, setModelName] = useState('gemini-4-hydrogen');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [proposals, setProposals] = useState<LexiconEntry[]>(() => activePatch?.entries ?? []);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set((activePatch?.entries ?? []).map(item => item.id)));
  const [meta, setMeta] = useState<{ model: string; generatedAt: string; rejectedCount: number; rejectedReasons: string[] }>({
    model: activePatch?.model ?? GEMINI_SNAPSHOT.model,
    generatedAt: activePatch?.generatedAt ?? GEMINI_SNAPSHOT.generatedAt,
    rejectedCount: 0,
    rejectedReasons: [],
  });

  const endpoint = new URL('./api/lexicon-suggest', document.baseURI).href;

  useEffect(() => {
    dialog.current?.showModal();
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      setHealth('static');
      return;
    }
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        setHealth('static');
        return;
      }
      const data = await response.json() as { configured?: boolean; model?: string };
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
    if (health !== 'ready' || running || !gapKeywords.length || !skus.length) return;
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setError('');
    setInfo('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keywords: gapKeywords, skus }),
        signal: controller.signal,
      });
      const data = await response.json() as SuggestResponse;
      if (!response.ok) throw new Error(data.error || 'Gemini 词典分析未完成。');
      const merged = mergePatchEntries(activePatch?.entries ?? [], data.proposals);
      setProposals(merged);
      setSelectedIds(new Set(merged.map(item => item.id)));
      setMeta({
        model: data.model,
        generatedAt: data.generatedAt,
        rejectedCount: data.rejectedCount ?? 0,
        rejectedReasons: data.rejectedReasons ?? [],
      });
      setInfo(data.proposals.length
        ? `新增 ${data.proposals.length} 条校验通过的词条，勾选后应用。`
        : '本批待核验词未发现新的确定同义表达。');
    } catch (failure) {
      if (!controller.signal.aborted) {
        const text = failure instanceof Error ? failure.message : '';
        setError(/[\u4e00-\u9fff]/.test(text) ? text : '本机 Gemini 服务连接中断，请重试。');
      }
    } finally {
      abort.current = null;
      if (!controller.signal.aborted) setRunning(false);
    }
  }

  function loadSnapshot() {
    if (mode !== 'colloquial') onSwitchToColloquial();
    setProposals(GEMINI_SNAPSHOT.proposals);
    setSelectedIds(new Set(GEMINI_SNAPSHOT.proposals.map(item => item.id)));
    setMeta({
      model: GEMINI_SNAPSHOT.model,
      generatedAt: GEMINI_SNAPSHOT.generatedAt,
      rejectedCount: GEMINI_SNAPSHOT.rejectedCount,
      rejectedReasons: GEMINI_SNAPSHOT.rejectedReasons,
    });
    setError('');
    setInfo(`已载入 ${GEMINI_SNAPSHOT.model} 预录快照（${GEMINI_SNAPSHOT.generatedAt}），同步切换至 3C 口语样例。`);
  }

  function toggleOne(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? new Set(proposals.map(item => item.id)) : new Set());
  }

  function exportPatchJson() {
    const entries = proposals.filter(item => selectedIds.has(item.id));
    const patch: LexiconPatch = {
      version: 1,
      model: meta.model,
      generatedAt: meta.generatedAt,
      entries,
    };
    const blob = new Blob([JSON.stringify(patch, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ai-lexicon-patch-${meta.generatedAt}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importPatchJson(file: File) {
    setError('');
    try {
      const text = await file.text();
      const normalized = normalizePatch(JSON.parse(text));
      if (!normalized || !normalized.entries.length) {
        setError('文件不含有效的词典补丁条目。');
        return;
      }
      const merged = mergePatchEntries(proposals, normalized.entries);
      setProposals(merged);
      setSelectedIds(new Set(merged.map(item => item.id)));
      setMeta({ model: normalized.model, generatedAt: normalized.generatedAt, rejectedCount: 0, rejectedReasons: [] });
      setInfo(`已导入 ${normalized.entries.length} 条补丁词条。`);
    } catch {
      setError('补丁 JSON 无法解析，请检查文件格式。');
    }
  }

  function applySelected() {
    const chosen = proposals.filter(item => selectedIds.has(item.id));
    if (!chosen.length) {
      onApplyPatch(null);
    } else {
      onApplyPatch({
        version: 1,
        model: meta.model,
        generatedAt: meta.generatedAt,
        entries: chosen,
      });
    }
    onClose();
  }

  const chosenCount = proposals.filter(item => selectedIds.has(item.id)).length;

  return <dialog ref={dialog} className="modal ai-modal" aria-labelledby="ai-lexicon-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-head">
      <div>
        <h2 id="ai-lexicon-title">AI 语义词典扩展</h2>
        <p>AI 提议同义别名 · 反幻觉校验 · 人工采纳后进入五维规则</p>
      </div>
      <button className="icon-button" aria-label="关闭 AI 词典面板" onClick={onClose}><Icon name="close" /></button>
    </div>

    <div className="modal-content ai-content">
      <div className={health === 'ready' ? 'lookup-state ready' : 'lookup-state'} role="status">
        {health === 'checking' && '正在检查本机 Gemini 服务…'}
        {health === 'ready' && `已连接本机 Gemini（${modelName}）· 当前待分析词 ${gapKeywords.length} 条`}
        {health === 'unconfigured' && '本机未配置 GEMINI_API_KEY，可先体验 Gemini 预录快照。'}
        {health === 'static' && '线上静态演示无后端密钥，可载入预录快照体验完整流程。'}
      </div>

      <div className="ai-toolbar">
        <button className="button primary" disabled={health !== 'ready' || running || !gapKeywords.length} onClick={() => void runGemini()}>
          <Icon name="spark" size={14} />{running ? 'Gemini 分析中…' : `调用 Gemini 分析（${gapKeywords.length} 词）`}
        </button>
        <button className="button" disabled={running} onClick={loadSnapshot}>
          载入 Gemini 预录快照
        </button>
        <input ref={fileInput} type="file" accept=".json" hidden onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void importPatchJson(file);
        }} />
        <button className="quiet-button" onClick={() => fileInput.current?.click()}>
          <Icon name="upload" size={13} />导入补丁
        </button>
        <button className="quiet-button" disabled={!chosenCount} onClick={exportPatchJson}>
          <Icon name="download" size={13} />导出 JSON
        </button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {info && <p className="mapping-summary" role="status">{info}</p>}

      {meta.rejectedCount > 0 && <details className="guard-box">
        <summary>反幻觉护栏已自动拦截 {meta.rejectedCount} 条不合规提议</summary>
        <ul>{meta.rejectedReasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      </details>}

      {proposals.length > 0 ? <>
        <div className="ai-list-head">
          <span>候选词条 {chosenCount} / {proposals.length} · 模型 {meta.model}</span>
          <div className="ai-select-actions">
            <button className="quiet-button" onClick={() => toggleAll(true)}>全选</button>
            <button className="quiet-button" onClick={() => toggleAll(false)}>全不选</button>
          </div>
        </div>
        <div className="proposal-list" role="list">
          {proposals.map(entry => {
            const checked = selectedIds.has(entry.id);
            return <label key={entry.id} className={checked ? 'proposal-row checked' : 'proposal-row'}>
              <input type="checkbox" checked={checked} onChange={() => toggleOne(entry.id)} />
              <div className="proposal-body">
                <div className="proposal-top">
                  <span className="dim-pill">{LEXICON_DIMENSION_LABELS[entry.dimension]}</span>
                  <strong>{entry.canonical}</strong>
                  <span className="arrow-sep">←</span>
                  <code className="alias-code">{entry.alias}</code>
                  <span className="source-tag">{SOURCE_LABELS[entry.source]}</span>
                </div>
                <p className="proposal-reason">{entry.reason}</p>
                {entry.exampleKeyword && <small className="proposal-example">原词：{entry.exampleKeyword}</small>}
              </div>
            </label>;
          })}
        </div>
      </> : <div className="ai-empty">
        <p>尚未生成词典候选。可调用本机 Gemini 或载入预录快照。</p>
      </div>}

      {diff && diff.transitions.length > 0 && <details className="diff-box" open>
        <summary>当前已应用补丁的规则变化（核心词 +{diff.addedCore} · 跃迁 {diff.transitions.length} 条）</summary>
        <div className="diff-list">
          {diff.transitions.slice(0, 12).map(item => <div key={item.skuId + item.keyword} className="diff-item">
            <strong>{item.keyword}</strong>
            <span>{item.skuTitle} · {item.fromScore} → {item.toScore}</span>
          </div>)}
        </div>
      </details>}
    </div>

    <div className="modal-actions">
      {activePatch && <button className="button" onClick={() => { onApplyPatch(null); onClose(); }}>撤回全部补丁</button>}
      <button className="button" onClick={onClose}>关闭</button>
      <button className="button primary" disabled={!proposals.length && !activePatch} onClick={applySelected}>
        {chosenCount ? `采纳 ${chosenCount} 条并重算` : '清空并重算'}
      </button>
    </div>
  </dialog>;
}

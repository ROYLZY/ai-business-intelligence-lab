import { useEffect, useRef, useState } from 'react';
import { parseCsvBrands, validateImportedTrack } from '../model/engine';
import type { BrandInput, TrackDataset } from '../types';

type EditableRow = {
  id: string;
  name: string;
  shortTag: string;
  role: BrandInput['role'];
  marketShare: number;
  avgPrice: number;
  productScore: number;
  premiumScore: number;
};

function toRows(track: TrackDataset): EditableRow[] {
  return track.brands.map(b => ({
    id: b.id,
    name: b.name,
    shortTag: b.shortTag,
    role: b.role,
    marketShare: b.marketShare,
    avgPrice: b.avgPrice,
    productScore: Math.round(b.dimensions.specRatio * 0.4 + b.dimensions.featureRarity * 0.35 + b.dimensions.slotCoverage * 0.25),
    premiumScore: Math.round(b.dimensions.brandMindshare * 0.45 + b.dimensions.highEndMix * 0.3 + b.dimensions.loyaltyMoat * 0.25),
  }));
}

export function ImportDialog({
  currentTrack,
  onClose,
  onImport,
}: {
  currentTrack: TrackDataset;
  onClose: () => void;
  onImport: (track: TrackDataset) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<EditableRow[]>(() => toRows(currentTrack));
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function updateRow(idx: number, patch: Partial<EditableRow>) {
    setRows(prev => prev.map((r, i) => i === idx ? { ...r, ...patch } : r));
  }

  function applyEditedRows() {
    const brands: BrandInput[] = rows.map((row, idx) => {
      const ref = currentTrack.brands[idx] ?? currentTrack.brands[0];
      const prod = Math.max(0, Math.min(100, Math.round(row.productScore) || 60));
      const prem = Math.max(0, Math.min(100, Math.round(row.premiumScore) || 55));
      return {
        ...ref,
        name: row.name.trim() || ref.name,
        bubbleLabel: (row.name.trim() || ref.name).slice(0, 11),
        shortTag: row.shortTag.trim() || ref.shortTag,
        marketShare: Math.max(0.5, Math.min(95, Number(row.marketShare) || ref.marketShare)),
        avgPrice: Math.max(500, Math.round(Number(row.avgPrice) || ref.avgPrice)),
        dimensions: {
          specRatio: prod,
          featureRarity: prod,
          slotCoverage: prod,
          brandMindshare: prem,
          highEndMix: prem,
          loyaltyMoat: prem,
        },
      };
    });
    onImport({
      ...currentTrack,
      id: currentTrack.id.endsWith('-edited') ? currentTrack.id : `${currentTrack.id}-edited`,
      name: currentTrack.name.includes('自定义') ? currentTrack.name : `${currentTrack.name}（自定义）`,
      subtitle: '本地参数微调 · 仅当前浏览器生效',
      brands,
    });
    onClose();
  }

  function downloadCsvTemplate() {
    const header = '品牌名称,阵营标签,角色(self/premium/balanced/value/price_war),市场份额%,均价元,产品硬实力(0-100),品牌溢价力(0-100)';
    const lines = rows.map(r => [r.name, r.shortTag, r.role, r.marketShare, r.avgPrice, r.productScore, r.premiumScore].join(','));
    const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `竞品数据模板-${currentTrack.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(file: File) {
    setError('');
    try {
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.csv')
        ? parseCsvBrands(text, currentTrack)
        : validateImportedTrack(JSON.parse(text));
      if (!parsed) {
        setError('文件格式不完整，请先下载 CSV 模板填写或检查字段。');
        return;
      }
      onImport(parsed);
      onClose();
    } catch {
      setError('文件无法解析，请上传 UTF-8 CSV 或有效 JSON。');
    }
  }

  return <dialog ref={dialog} className="glass-modal editor-modal" aria-labelledby="imp-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-head">
      <div>
        <h2 id="imp-title">调整竞品参数或导入本地表</h2>
        <p>直接改数字即可实时重画态势图 · 数据仅留在当前浏览器内不外传</p>
      </div>
      <button className="btn-ghost" onClick={onClose}>关闭</button>
    </div>
    <div className="modal-body">
      <div className="editor-table-wrap">
        <table className="editor-table">
          <thead>
            <tr>
              <th>品牌 / 阵营</th>
              <th>均价（元）</th>
              <th>份额 %</th>
              <th>产品力</th>
              <th>品牌溢价</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => <tr key={row.id}>
              <td><input value={row.name} aria-label={`品牌名称 ${idx + 1}`} onChange={e => updateRow(idx, { name: e.target.value })} /></td>
              <td><input type="number" min={500} step={500} value={row.avgPrice} aria-label={`均价 ${idx + 1}`} onChange={e => updateRow(idx, { avgPrice: Number(e.target.value) })} /></td>
              <td><input type="number" min={1} max={90} step={0.5} value={row.marketShare} aria-label={`份额 ${idx + 1}`} onChange={e => updateRow(idx, { marketShare: Number(e.target.value) })} /></td>
              <td><input type="number" min={0} max={100} value={row.productScore} aria-label={`产品力 ${idx + 1}`} onChange={e => updateRow(idx, { productScore: Number(e.target.value) })} /></td>
              <td><input type="number" min={0} max={100} value={row.premiumScore} aria-label={`品牌溢价 ${idx + 1}`} onChange={e => updateRow(idx, { premiumScore: Number(e.target.value) })} /></td>
            </tr>)}
          </tbody>
        </table>
      </div>

      <div className="modal-toolbar">
        <button className="btn-primary" onClick={applyEditedRows}>应用参数并重画地图</button>
        <input ref={fileRef} type="file" accept=".csv,.json" hidden onChange={e => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void handleFile(f);
        }} />
        <button className="btn-secondary" onClick={() => fileRef.current?.click()}>导入 CSV / JSON</button>
        <button className="btn-secondary" onClick={downloadCsvTemplate}>下载 CSV 模板</button>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  </dialog>;
}

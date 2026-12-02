import { useEffect, useMemo, useRef, useState } from 'react';
import { autoMap, bestSheet, convert, FIELDS, headerRow } from './import-data';
import type { ImportResult, Sheet } from './import-data';
import { Icon } from './Icon';
import { SLOT_NAMES } from './types';
import type { Slot } from './types';

export type PendingUpload = { slot: Slot; name: string; sheets: Sheet[] };
export type SavedImport = { name: string; sheet: string; summary: ImportResult };

export function UploadDialog({ item, cancel, confirm }: { item: PendingUpload; cancel: () => void;
  confirm: (slot: Slot, imported: SavedImport) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const initial = bestSheet(item.sheets, item.slot);
  const [sheetIndex, setSheetIndex] = useState(initial);
  const [row, setRow] = useState(() => headerRow(item.sheets[initial], item.slot));
  const [mapping, setMapping] = useState(() => autoMap(item.sheets[initial].rows[headerRow(item.sheets[initial], item.slot)] ?? [], item.slot));
  const sheet = item.sheets[sheetIndex];
  const headers = sheet.rows[row] ?? [];
  const result = useMemo(() => convert(sheet, row, mapping, item.slot, item.name), [sheet, row, mapping, item.slot, item.name]);

  useEffect(() => { dialog.current?.showModal(); }, []);

  function selectHeader(index: number, selected: Sheet) {
    const upper = Math.min(99, selected.rows.length - 1);
    const safe = Math.max(0, Math.min(index, upper));
    setRow(safe);
    setMapping(autoMap(selected.rows[safe] ?? [], item.slot));
  }
  return <dialog ref={dialog} className="modal" aria-labelledby="upload-heading"
    onCancel={event => { event.preventDefault(); cancel(); }}>
    <div className="modal-head">
      <div><h2 id="upload-heading">核对{SLOT_NAMES[item.slot]}字段</h2><p>{item.name}</p></div>
      <button className="icon-button" aria-label="关闭映射" onClick={cancel}><Icon name="close" /></button>
    </div>
    <div className="modal-content">
      <div className="mapping-controls">
        <label>工作表<select value={sheetIndex} onChange={event => {
          const index = Number(event.target.value);
          setSheetIndex(index); selectHeader(headerRow(item.sheets[index], item.slot), item.sheets[index]);
        }}>{item.sheets.map((value, index) => <option value={index} key={index}>{value.name}</option>)}</select></label>
        <label>表头所在行<input type="number" min="1" max={Math.min(100, sheet.rows.length || 1)} value={row + 1}
          onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) selectHeader(event.target.valueAsNumber - 1, sheet); }} /></label>
      </div>
      <div className="mapping-grid">
        {FIELDS[item.slot].map(field => <label key={field.key}>{field.label}{field.required && '（必需）'}
          <select value={mapping[field.key]} onChange={event => {
            const index = Number(event.target.value);
            setMapping(previous => ({ ...previous, [field.key]: index }));
          }}>
            <option value={-1}>未映射</option>
            {headers.map((header, index) => <option value={index} key={index}>{index + 1}. {header || '空列'}</option>)}
          </select>
        </label>)}
      </div>
      <p className="mapping-summary">可导入 {result.records.length} 条 · 重复 {result.duplicates} 条 · 跳过 {result.skipped} 条</p>
      {result.blocked.map(message => <p className="error" role="alert" key={message}>{message}</p>)}
      {result.issues.length > 0 && <ul className="import-issues">{result.issues.map(message => <li key={message}>{message}</li>)}</ul>}
      {result.records.length > 0 && <div className="preview-table" tabIndex={0} aria-label="字段映射预览">
        <table><thead><tr>{FIELDS[item.slot].filter(field => mapping[field.key] >= 0).map(field => <th key={field.key}>{field.label}</th>)}</tr></thead>
          <tbody>{sheet.rows.slice(row + 1, row + 4).map((source, index) => <tr key={index}>
            {FIELDS[item.slot].filter(field => mapping[field.key] >= 0).map(field => <td key={field.key}>{source[mapping[field.key]] || '—'}</td>)}
          </tr>)}</tbody></table>
      </div>}
    </div>
    <div className="modal-actions"><button className="button" onClick={cancel}>取消</button>
      <button className="button primary" disabled={result.blocked.length > 0}
        onClick={() => confirm(item.slot, { name: item.name, sheet: sheet.name, summary: result })}>确认导入</button>
    </div>
  </dialog>;
}

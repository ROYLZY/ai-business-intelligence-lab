import { useEffect, useRef, useState } from 'react';
import { validateImportedTrack } from '../model/engine';
import type { TrackDataset } from '../types';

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
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function downloadTemplate() {
    const blob = new Blob([JSON.stringify(currentTrack, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `competitive-track-template-${currentTrack.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(file: File) {
    setError('');
    try {
      const raw = JSON.parse(await file.text());
      const parsed = validateImportedTrack(raw);
      if (!parsed) {
        setError('JSON 缺少赛道名称、3–7 个价格带或 2–8 个品牌评分结构，请先下载模板对照。');
        return;
      }
      onImport(parsed);
      onClose();
    } catch {
      setError('文件无法解析为有效 JSON。');
    }
  }

  return <dialog ref={dialog} className="glass-modal compact" aria-labelledby="imp-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-head">
      <div>
        <h2 id="imp-title">导入本地竞品数据</h2>
        <p>仅在当前浏览器内存重算，不上传服务器</p>
      </div>
      <button className="btn-ghost" onClick={onClose}>关闭</button>
    </div>
    <div className="modal-body">
      <div className="modal-toolbar">
        <input ref={fileRef} type="file" accept=".json" hidden onChange={e => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) void handleFile(f);
        }} />
        <button className="btn-primary" onClick={() => fileRef.current?.click()}>选择 JSON 文件</button>
        <button className="btn-secondary" onClick={downloadTemplate}>下载当前赛道模板</button>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  </dialog>;
}

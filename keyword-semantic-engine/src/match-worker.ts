import { analyze } from './semantics';
import type { Inputs } from './types';

self.onmessage = (event: MessageEvent<Inputs>) => {
  try { self.postMessage({ result: analyze(event.data) }); }
  catch { self.postMessage({ error: '匹配未完成，请检查文件或减少单批 SKU 和关键词数量。' }); }
};

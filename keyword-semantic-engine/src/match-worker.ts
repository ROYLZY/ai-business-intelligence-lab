import { analyze } from './semantics';
import type { Inputs, LexiconPatch } from './types';

type WorkerRequest = Inputs | { inputs: Inputs; patch?: LexiconPatch | null };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  try {
    const data = event.data;
    const result = 'inputs' in data ? analyze(data.inputs, data.patch) : analyze(data);
    self.postMessage({ result });
  } catch {
    self.postMessage({ error: '匹配未完成，请检查文件或减少单批 SKU 和关键词数量。' });
  }
};

import type { Sku } from './types.ts';

export const MAX_LOOKUP_SKUS = 100;

export function normalizeSkuId(value: string) {
  const text = value.normalize('NFKC').trim();
  if (!/^\d{1,16}$/.test(text)) return null;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

export function parseSkuInput(input: string) {
  const tokens = input.split(/[\s,，;；、]+/).filter(Boolean);
  const invalid: string[] = [];
  const ids = new Set<string>();
  for (const token of tokens) {
    const id = normalizeSkuId(token);
    if (id === null) invalid.push(token);
    else ids.add(id);
  }
  return { ids: [...ids], invalid };
}

export const splitSkuField = (value: string) =>
  [...new Set(value.split(/[|｜;；、，,\n]+/).map(item => item.trim()).filter(Boolean))].slice(0, 30);

export type SkuLookupResponse = { records: Sku[]; unresolved: string[] };

import baseLexiconData from './lexicon/base.json' with { type: 'json' };
import { fold } from './normalize.ts';
import type { Analysis, AnalysisDiff, DiffTransition, LexiconDimension, LexiconEntry, LexiconEntrySource, LexiconPatch, Sku, Status } from './types.ts';

export type Dictionary = Record<string, string[]>;
export type BaseLexicon = {
  categories: Dictionary;
  brands: Dictionary;
  scenes: Dictionary;
  features: Dictionary;
};

export const BASE_LEXICON: BaseLexicon = baseLexiconData;

const VALID_DIMENSIONS: ReadonlySet<string> = new Set(['category', 'brand', 'scene', 'feature']);
const VALID_SOURCES: ReadonlySet<string> = new Set(['ai-live', 'ai-snapshot', 'manual']);
const NEGATIVE_PREFIX = /^(?:不要|不需要|不买|排除|不带|无需|不要买|无|非|免)/;

export type RejectedProposal = {
  alias: string;
  canonical: string;
  dimension: string;
  reason: string;
};

export type ValidationResult = {
  accepted: LexiconEntry[];
  rejected: RejectedProposal[];
};

function dictionaryFor(dimension: LexiconDimension, base: BaseLexicon): Dictionary {
  switch (dimension) {
    case 'category': return base.categories;
    case 'brand': return base.brands;
    case 'scene': return base.scenes;
    case 'feature': return base.features;
  }
}

function allowedCanonicals(dimension: LexiconDimension, skus: Sku[], base: BaseLexicon): Map<string, string> {
  const map = new Map<string, string>();
  const dict = dictionaryFor(dimension, base);
  for (const label of Object.keys(dict)) map.set(fold(label), label);
  if (dimension === 'brand') {
    for (const sku of skus) {
      const value = sku.brand.trim();
      if (value && !map.has(fold(value))) map.set(fold(value), value);
    }
  } else if (dimension === 'category') {
    for (const sku of skus) {
      const value = sku.category.trim();
      if (value && !map.has(fold(value))) map.set(fold(value), value);
    }
  } else if (dimension === 'scene') {
    for (const sku of skus) {
      for (const scene of sku.scenes) {
        const value = scene.trim();
        if (value && !map.has(fold(value))) map.set(fold(value), value);
      }
    }
  } else if (dimension === 'feature') {
    for (const sku of skus) {
      for (const feat of sku.features) {
        const value = feat.trim();
        if (value && !map.has(fold(value))) map.set(fold(value), value);
      }
    }
  }
  return map;
}

function existingAliases(dimension: LexiconDimension, base: BaseLexicon): Set<string> {
  const set = new Set<string>();
  const dict = dictionaryFor(dimension, base);
  for (const [label, aliases] of Object.entries(dict)) {
    set.add(fold(label));
    for (const alias of aliases) set.add(fold(alias));
  }
  return set;
}

export function validateProposals(
  rawProposals: unknown[],
  keywords: string[],
  skus: Sku[],
  source: LexiconEntrySource = 'ai-live',
  base: BaseLexicon = BASE_LEXICON,
): ValidationResult {
  const foldedKeywords = keywords.map(keyword => ({ raw: keyword, folded: fold(keyword) })).filter(item => item.folded);
  const accepted: LexiconEntry[] = [];
  const rejected: RejectedProposal[] = [];
  const seen = new Set<string>();

  for (const raw of rawProposals) {
    if (!raw || typeof raw !== 'object') {
      rejected.push({ alias: '', canonical: '', dimension: '', reason: '条目不是有效对象' });
      continue;
    }
    const item = raw as Record<string, unknown>;
    const dimension = typeof item.dimension === 'string' ? item.dimension.trim() : '';
    const canonicalRaw = typeof item.canonical === 'string' ? item.canonical.trim() : '';
    const alias = typeof item.alias === 'string' ? item.alias.trim() : '';
    const exampleInput = typeof item.exampleKeyword === 'string' ? item.exampleKeyword.trim() : '';
    const reason = typeof item.reason === 'string' ? item.reason.trim().slice(0, 120) : '';

    if (!VALID_DIMENSIONS.has(dimension)) {
      rejected.push({ alias, canonical: canonicalRaw, dimension, reason: '维度不在允许范围（category/brand/scene/feature）' });
      continue;
    }
    const dim = dimension as LexiconDimension;
    const foldedAlias = fold(alias);
    const foldedCanonical = fold(canonicalRaw);

    if (!foldedAlias || foldedAlias.length < 2 || alias.length > 24) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '别名长度须为 2 至 24 个字符' });
      continue;
    }
    if (!foldedCanonical || canonicalRaw.length > 24) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '标准名缺失或过长' });
      continue;
    }
    if (NEGATIVE_PREFIX.test(foldedAlias)) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '别名不可携带否定前缀' });
      continue;
    }
    if (/^\d+(?:\.\d+)?$/.test(foldedAlias)) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '纯数字不可作为词典别名' });
      continue;
    }

    // 反幻觉校验 1：别名必须在提交的原词中字面出现
    const matchingKeyword = foldedKeywords.find(entry => entry.folded.includes(foldedAlias));
    if (!matchingKeyword) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '别名未在本次提交的原词中出现（拦截幻觉）' });
      continue;
    }

    // 反幻觉校验 2：标准名必须对应已知词典或当前 SKU 清单已声明的实体
    const allowed = allowedCanonicals(dim, skus, base);
    const resolvedCanonical = allowed.get(foldedCanonical);
    if (!resolvedCanonical) {
      rejected.push({ alias, canonical: canonicalRaw, dimension: dim, reason: '标准名不在词典或当前 SKU 资料范围内' });
      continue;
    }

    // 反重复校验：基础词典已包含该别名则跳过
    if (existingAliases(dim, base).has(foldedAlias)) {
      rejected.push({ alias, canonical: resolvedCanonical, dimension: dim, reason: '基础词典已覆盖该别名' });
      continue;
    }

    const dedupeKey = dim + '::' + foldedAlias;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const verifiedExample = exampleInput && foldedKeywords.some(entry => entry.raw === exampleInput && entry.folded.includes(foldedAlias))
      ? exampleInput
      : matchingKeyword.raw;

    accepted.push({
      id: `${dim}:${foldedCanonical}:${foldedAlias}`,
      dimension: dim,
      canonical: resolvedCanonical,
      alias,
      exampleKeyword: verifiedExample,
      reason: reason || '语义同义表达归并',
      source,
    });
  }

  return { accepted, rejected };
}

export function normalizePatch(raw: unknown): LexiconPatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.entries)) return null;
  const entries: LexiconEntry[] = [];
  const seen = new Set<string>();
  for (const item of obj.entries) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const dimension = typeof row.dimension === 'string' ? row.dimension.trim() : '';
    const canonical = typeof row.canonical === 'string' ? row.canonical.trim() : '';
    const alias = typeof row.alias === 'string' ? row.alias.trim() : '';
    if (!VALID_DIMENSIONS.has(dimension) || !canonical || fold(alias).length < 2 || alias.length > 24 || canonical.length > 24) continue;
    const key = dimension + '::' + fold(alias);
    if (seen.has(key)) continue;
    seen.add(key);
    const sourceRaw = typeof row.source === 'string' && VALID_SOURCES.has(row.source) ? row.source as LexiconEntrySource : 'manual';
    entries.push({
      id: typeof row.id === 'string' && row.id ? row.id : `${dimension}:${fold(canonical)}:${fold(alias)}`,
      dimension: dimension as LexiconDimension,
      canonical,
      alias,
      exampleKeyword: typeof row.exampleKeyword === 'string' ? row.exampleKeyword.trim().slice(0, 120) : '',
      reason: typeof row.reason === 'string' ? row.reason.trim().slice(0, 120) : '',
      source: sourceRaw,
    });
  }
  return {
    version: 1,
    model: typeof obj.model === 'string' && obj.model.trim() ? obj.model.trim().slice(0, 64) : 'manual',
    generatedAt: typeof obj.generatedAt === 'string' && obj.generatedAt.trim() ? obj.generatedAt.trim().slice(0, 32) : new Date().toISOString().slice(0, 10),
    entries,
  };
}

export function mergePatchEntries(existing: LexiconEntry[], incoming: LexiconEntry[]): LexiconEntry[] {
  const map = new Map<string, LexiconEntry>();
  for (const item of existing) map.set(item.dimension + '::' + fold(item.alias), item);
  for (const item of incoming) map.set(item.dimension + '::' + fold(item.alias), item);
  return [...map.values()];
}

export function summarizeDiff(before: Analysis, after: Analysis): AnalysisDiff {
  let addedCore = 0;
  let resolvedReview = 0;
  let scoreIncreased = 0;
  const transitions: DiffTransition[] = [];

  const beforeMap = new Map(before.bySku.map(item => [item.sku.id, item]));
  for (const afterSku of after.bySku) {
    const beforeSku = beforeMap.get(afterSku.sku.id);
    if (!beforeSku) continue;
    addedCore += Math.max(0, afterSku.counts.core - beforeSku.counts.core);
    resolvedReview += Math.max(0, beforeSku.counts.review - afterSku.counts.review);

    const beforeRows = new Map<string, { status: Status; score: number }>();
    for (const status of ['core', 'review', 'excluded'] as const) {
      for (const row of beforeSku.rows[status]) {
        beforeRows.set(row.key, { status, score: row.score });
      }
    }
    for (const status of ['core', 'review', 'excluded'] as const) {
      for (const row of afterSku.rows[status]) {
        const prev = beforeRows.get(row.key);
        if (!prev) continue;
        if (row.score > prev.score) scoreIncreased++;
        if (prev.status !== status) {
          transitions.push({
            skuId: afterSku.sku.id,
            skuTitle: afterSku.sku.title,
            keyword: row.keyword,
            fromStatus: prev.status,
            toStatus: status,
            fromScore: prev.score,
            toScore: row.score,
          });
        }
      }
    }
  }

  transitions.sort((a, b) => Number(b.toStatus === 'core') - Number(a.toStatus === 'core') || (b.toScore - b.fromScore) - (a.toScore - a.fromScore));
  return { addedCore, resolvedReview, scoreIncreased, transitions };
}

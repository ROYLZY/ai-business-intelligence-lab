import { BASE_LEXICON } from './lexicon.ts';
import type { Dictionary } from './lexicon.ts';
import { fold } from './normalize.ts';
import { DIMENSIONS } from './types.ts';
import type { Analysis, Dimension, Evidence, Hit, Inputs, LexiconDimension, LexiconPatch, Match, Sku, SkuResult, Status } from './types.ts';

type LexiconItem = { label: string; token: string; rawAlias: string; ai?: boolean };
type Occurrence = { label: string; value: string; start: number; negative: boolean; ai?: boolean; rawAlias?: string };
type Budget = { low: number; high: number; text: string; strictLow?: boolean; strictHigh?: boolean };
type NumericSpec = { kind: string; value: number; min: boolean; text: string; negative: boolean };
type Candidate = { key: string; text: string; evidence: Evidence[]; sources: number };
type Lexicon = LexiconItem[];

const afterSales = /维修|售后|退货|换货|保修|驱动下载|清理教程|故障|拆机教程|换电池|维修点|返修/;
const comparisonWords = /怎么选|如何选|哪个好|哪款|选哪个|选什么|选多大|够不够|够用吗|够吗|合适|对比|推荐|测评|性价比|什么牌子/;
const purchaseWords = /怎么买|买什么|该买什么|购买|哪里买|到手价|多少钱|价格|现货|优惠|值不值得买|京东自营/;

function lexicon(dictionary: Dictionary, aiEntries: { canonical: string; alias: string }[] = []): Lexicon {
  const baseItems: LexiconItem[] = Object.entries(dictionary).flatMap(([label, aliases]) => [label, ...aliases]
    .map(raw => ({ label, rawAlias: raw, token: fold(raw), ai: false }))
    .filter(item => item.token.length > 1));
  const aiItems: LexiconItem[] = aiEntries
    .map(entry => ({ label: entry.canonical, rawAlias: entry.alias, token: fold(entry.alias), ai: true }))
    .filter(item => item.token.length > 1);
  // Deduplicate by token+label while preserving base entries over duplicate ai entries
  const seen = new Set<string>();
  const merged: LexiconItem[] = [];
  for (const item of [...baseItems, ...aiItems]) {
    const key = item.label + '::' + item.token;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged.sort((a, b) => b.token.length - a.token.length || Number(Boolean(a.ai)) - Number(Boolean(b.ai)));
}

function patchEntriesFor(patch: LexiconPatch | null | undefined, dimension: LexiconDimension) {
  return (patch?.entries ?? []).filter(entry => entry.dimension === dimension)
    .map(entry => ({ canonical: entry.canonical, alias: entry.alias }));
}

function markedNegative(text: string, position: number) {
  return /(?:不要|不需要|不买|排除|不带|无需|不要买|无|非|免)$/.test(text.slice(Math.max(0, position - 4), position));
}

function occurrences(text: string, entries: Lexicon): Occurrence[] {
  const hits: Occurrence[] = [];
  const taken: { start: number; end: number }[] = [];
  const labels = new Set<string>();
  for (const { label, token, ai, rawAlias } of entries) {
    const pureLatin = /^[a-z]+$/.test(token);
    const alnumLatin = !pureLatin && /^[a-z0-9]+$/.test(token);
    let from = 0;
    while (from < text.length) {
      const start = text.indexOf(token, from);
      if (start < 0) break;
      const end = start + token.length;
      from = end;
      if (pureLatin && (/[a-z]/.test(text[start - 1] ?? '') || /[a-z]/.test(text[end] ?? ''))) continue;
      if (alnumLatin && (/[a-z0-9]/.test(text[start - 1] ?? '') || /[a-z0-9]/.test(text[end] ?? ''))) continue;
      const negative = markedNegative(text, start);
      const key = label + (negative ? '-' : '+');
      if (labels.has(key) || taken.some(range => start < range.end && end > range.start)) continue;
      taken.push({ start, end });
      labels.add(key);
      hits.push({ label, value: text.slice(start, end), start, negative, ai, rawAlias });
      break;
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

const baseCategoryLexicon = lexicon(BASE_LEXICON.categories);
const canonicalWith = (value: string, catLex: Lexicon) => occurrences(fold(value), catLex)[0]?.label ?? value.trim();
const amount = (value: string, unit: string) => Number(value.replace(/,/g, '')) * (unit === '万' ? 10000 : 1);
const PRICE_NUM = '(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)';
const priceRange = new RegExp(PRICE_NUM + '(万)?(?:元|块)?(?:至|到|~|－|–|-)' + PRICE_NUM + '(万)?(?:元|块)');
const priceSuffix = new RegExp(PRICE_NUM + '(万)?(?:元|块)?(及以下|及以上|以内|以下|以上|起步|起售|左右|内|起)');
const pricePrefix = new RegExp('(预算|不超过|不低于|低于|高于|≤|≥|<|>|[¥￥])' + PRICE_NUM + '(万)?(?:元|块)?');
const priceExact = new RegExp(PRICE_NUM + '(万)?(?:元|块)');

function budget(text: string): Budget | null {
  const range = priceRange.exec(text);
  if (range) {
    const low = amount(range[1], range[2] || range[4]), high = amount(range[3], range[4]);
    return { low, high, text: range[0] };
  }
  const suffix = priceSuffix.exec(text);
  if (suffix) {
    const n = amount(suffix[1], suffix[2]);
    if (n >= 100 || /元|块/.test(suffix[0])) {
      if (suffix[3] === '左右') return { low: n * .9, high: n * 1.1, text: suffix[0] };
      if (/以上|起/.test(suffix[3])) return { low: n, high: Infinity, text: suffix[0] };
      return { low: 0, high: n, text: suffix[0] };
    }
  }
  const prefix = pricePrefix.exec(text);
  if (prefix) {
    const n = amount(prefix[2], prefix[3]);
    if (/^[¥￥]$/.test(prefix[1])) return { low: n, high: n, text: prefix[0] };
    if (/不低于|高于|≥|>/.test(prefix[1])) return { low: n, high: Infinity, text: prefix[0], strictLow: /^(高于|>)$/.test(prefix[1]) };
    return { low: 0, high: n, text: prefix[0], strictHigh: /^(低于|<)$/.test(prefix[1]) };
  }
  const exact = priceExact.exec(text);
  if (exact) {
    const n = amount(exact[1], exact[2]);
    return { low: n, high: n, text: exact[0] };
  }
  return null;
}

function numericSpecs(text: string): NumericSpec[] {
  const found: NumericSpec[] = [];
  const re = /(\d+(?:\.\d+)?)(tb|gb|g)(?:统一)?(内存|运存|显存|存储|硬盘|固态|ssd)?/g;
  for (const match of text.matchAll(re)) {
    const starts = match.index ?? 0;
    if (/\d/.test(text[starts - 1] ?? '')) continue;
    const prefix = text.slice(Math.max(0, starts - 5), starts);
    const suffix = text.slice(starts + match[0].length, starts + match[0].length + 3);
    const field = match[3] || prefix.match(/(内存|运存|显存|存储|硬盘|固态|ssd)$/)?.[1];
    const n = Number(match[1]) * (match[2] === 'tb' ? 1024 : 1);
    if (!field && match[2] === 'g' && /^hz|^手机|^网络/.test(suffix)) continue;
    if (!field && ![4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 256, 512, 1024, 2048, 4096].includes(n)) continue;
    const kind = field === '显存' ? '显存'
      : field ? /内存|运存/.test(field) ? '内存' : '存储'
        : match[2] === 'tb' || n >= 256 ? '存储' : '内存';
    found.push({ kind, value: n, min: /至少|不低于|≥/.test(prefix) || /^(及以上|以上)/.test(suffix),
      text: match[0], negative: markedNegative(text, starts) });
  }
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(英寸|寸)/g)) {
    found.push({ kind: '尺寸', value: Number(match[1]), min: false, text: match[0], negative: markedNegative(text, match.index ?? 0) });
  }
  for (const match of text.matchAll(/(?:rtx|rx|gtx)\s*\d{3,4}(?:ti|super|xtx|xt)?/g)) {
    const model = match[0];
    const kind = model.match(/^[a-z]+/)![0] + (model.match(/[a-z]+$/)?.[0] ?? '');
    found.push({ kind: 'GPU · ' + kind, value: Number(model.match(/\d+/)![0]),
      min: false, text: model, negative: markedNegative(text, match.index ?? 0) });
  }
  return found;
}

const hit = (dimension: Dimension, points: number, status: Hit['status'], term: string, reason: string, aiTerms?: string[]): Hit =>
  aiTerms?.length ? { dimension, points, status, term, reason, aiTerms } : { dimension, points, status, term, reason };
const labelItems = (items: Occurrence[]) => items.map(item => (item.negative ? '排除 ' : '') + item.label).join('、');
const collectAiTerms = (items: Occurrence[]) => [...new Set(items.filter(item => item.ai).map(item => item.rawAlias || item.value))];

function priceHit(term: string, sku: Sku, bounds: Budget | null) {
  if (!bounds) return /预算|[¥￥]|元(?:以内|以下|以上)/.test(term)
    ? hit('price', 3, 'review', '', '词中存在价格表达，需核验数值或边界。')
    : hit('price', 8, 'absent', '', '未表达价格边界。');
  if (bounds.low > bounds.high) return hit('price', 0, 'review', bounds.text, '价格区间前后冲突。');
  if (sku.price === null) return hit('price', 3, 'review', bounds.text, 'SKU 未提供可售价格。');
  const valid = (bounds.strictLow ? sku.price > bounds.low : sku.price >= bounds.low)
    && (bounds.strictHigh ? sku.price < bounds.high : sku.price <= bounds.high);
  return hit('price', valid ? 15 : 0, valid ? 'match' : 'conflict', bounds.text,
    'SKU 价格 ¥' + sku.price.toLocaleString('zh-CN') + (valid ? '，满足词中价格条件。' : '，超出词中价格条件。'));
}

function sceneHit(terms: Occurrence[], skuScenes: Set<string>) {
  if (!terms.length) return hit('scene', 8, 'absent', '', '未表达明确使用场景。');
  const aiTerms = collectAiTerms(terms);
  const matched = terms.filter(item => !item.negative && skuScenes.has(item.label));
  const conflicts = terms.filter(item => item.negative && skuScenes.has(item.label));
  if (conflicts.length) return hit('scene', 0, 'review', labelItems(terms), 'SKU 场景和词中排除条件需核对。', aiTerms);
  if (matched.length === terms.length) return hit('scene', 20, 'match', labelItems(terms), '商品资料已注明相应场景。', aiTerms);
  return hit('scene', matched.length ? 12 : 5, 'review', labelItems(terms), '有场景需求缺少商品资料佐证。', aiTerms);
}

function brandHit(terms: Occurrence[], skuBrand: string) {
  if (!terms.length) return hit('brand', 8, 'absent', '', '未出现识别范围内的品牌偏好。');
  const aiTerms = collectAiTerms(terms);
  if (!skuBrand) return hit('brand', 4, 'review', labelItems(terms), 'SKU 未提供品牌。', aiTerms);
  if (terms.some(item => item.negative && item.label === skuBrand)) return hit('brand', 0, 'conflict', labelItems(terms), '搜索词明确排除了该 SKU 品牌。', aiTerms);
  const positive = terms.filter(item => !item.negative);
  if (positive.length && !positive.some(item => item.label === skuBrand)) return hit('brand', 0, 'conflict', labelItems(terms), '搜索词指定品牌与 SKU 品牌不同。', aiTerms);
  if (positive.length > 1) return hit('brand', 7, 'review', labelItems(terms), '涉及多品牌比较，需要人工确认适用方式。', aiTerms);
  return hit('brand', 15, 'match', labelItems(terms), positive.length ? '品牌一致。' : 'SKU 品牌不在明确排除范围。', aiTerms);
}

function specHit(terms: Occurrence[], numbers: NumericSpec[], inventory: ReturnType<typeof prepareSku>, model: boolean) {
  const missing: string[] = [], conflicts: string[] = [], matched: string[] = [];
  const aiTerms = collectAiTerms(terms);
  for (const item of terms) {
    if (item.negative && inventory.positive.has(item.label) || !item.negative && inventory.negative.has(item.label)) {
      conflicts.push(item.label);
    } else if (item.negative ? inventory.negative.has(item.label) : inventory.positive.has(item.label)) {
      matched.push(item.label);
    } else {
      missing.push((item.negative ? '排除 ' : '') + item.label);
    }
  }
  const byKind = new Map<string, NumericSpec[]>();
  for (const item of numbers) {
    const group = byKind.get(item.kind) ?? [];
    group.push(item);
    byKind.set(item.kind, group);
  }
  for (const [kind, items] of byKind) {
    const values = inventory.specs.filter(spec => spec.kind === kind && !spec.negative).map(spec => spec.value);
    if (!values.length) {
      for (const item of items) missing.push(item.text);
      continue;
    }
    const positives = items.filter(item => !item.negative);
    const negatives = items.filter(item => item.negative);
    for (const item of negatives) {
      const passes = values.filter(value => value !== item.value);
      if (!passes.length) conflicts.push(item.text);
      else if (passes.length !== values.length) missing.push(item.text);
      else matched.push(item.text);
    }
    const distinctPositives = new Set(positives.map(item => item.value));
    if (distinctPositives.size > 1) {
      // 同维多值对比（如「64GB 和 128GB 怎么选」）：命中其一即视为可承接该选型对比
      const hitItem = positives.find(item => values.some(value => item.min ? value >= item.value : value === item.value));
      if (hitItem) matched.push(hitItem.text);
      else conflicts.push(positives.map(item => item.text).join('/'));
    } else {
      for (const item of positives) {
        const passes = values.filter(value => item.min ? value >= item.value : value === item.value);
        if (!passes.length) conflicts.push(item.text);
        else if (passes.length !== values.length) missing.push(item.text);
        else matched.push(item.text);
      }
    }
  }
  const text = [...terms.map(item => item.label), ...numbers.map(item => item.text)].join('、');
  if (conflicts.length) return hit('spec', 0, 'conflict', conflicts.join('、'), '与 SKU 已标注配置冲突。', aiTerms);
  if (missing.length) return hit('spec', matched.length ? 22 : 8, 'review', missing.join('、'), 'SKU 标题或配置中未找到全部需求佐证。', aiTerms);
  if (matched.length || model) return hit('spec', 35, 'match', text || '明确型号', '已由 SKU 的型号或明确规格承接。', aiTerms);
  return hit('spec', 16, 'absent', '', '词中未声明明确配置。');
}

function intentHit(text: string) {
  const service = text.match(afterSales)?.[0];
  if (service) return hit('intent', 0, 'conflict', service, '售后或维修意图，移出本次获客词包。');
  const compare = text.match(comparisonWords)?.[0];
  if (compare) return hit('intent', 13, 'match', compare, '比较或主动筛选。');
  const purchase = text.match(purchaseWords)?.[0];
  if (purchase) return hit('intent', 15, 'match', purchase, '明确询价或购买。');
  return hit('intent', 9, 'absent', '', '未出现明确购买阶段词。');
}

function prepareSku(sku: Sku, brandLexicon: Lexicon, categoryAliases: Lexicon, scenarioLexicon: Lexicon, featureLexicon: Lexicon) {
  const productText = fold([sku.title, ...sku.features, ...sku.scenes].join('｜'));
  const hits = occurrences(productText, featureLexicon);
  const custom = sku.features.map(fold).filter(text => /^[\p{L}\p{N}+.-]{2,16}$/u.test(text)
    && /[\p{Script=Han}a-z]/u.test(text) && numericSpecs(text).length === 0
    && occurrences(text, featureLexicon).length === 0);
  const skuScenes = new Set(occurrences(productText, scenarioLexicon).filter(item => !item.negative).map(item => item.label));
  for (const scene of sku.scenes) {
    const trimmed = scene.trim();
    if (trimmed) skuScenes.add(trimmed);
  }
  const detectedCategory = occurrences(fold(sku.title), categoryAliases)[0]?.label;
  return {
    sku, cat: canonicalWith(sku.category, categoryAliases) || detectedCategory || '',
    brand: occurrences(fold(sku.brand), brandLexicon)[0]?.label || sku.brand,
    scene: skuScenes, specs: numericSpecs(productText), custom: lexicon(Object.fromEntries(custom.map(value => [value, [value]]))),
    positive: new Set([...hits.filter(item => !item.negative).map(item => item.label), ...custom]),
    negative: new Set(hits.filter(item => item.negative).map(item => item.label)),
  };
}

function candidates(evidence: Evidence[]) {
  const records = new Map<string, Candidate>();
  for (const row of evidence) {
    const key = fold(row.keyword);
    if (!key) continue;
    const found = records.get(key);
    if (found) found.evidence.push(row);
    else records.set(key, { key, text: row.keyword, evidence: [row], sources: 1 });
  }
  for (const candidate of records.values()) candidate.sources = new Set(candidate.evidence.map(row => row.source)).size;
  return [...records.values()];
}

export function analyze(input: Inputs, patch?: LexiconPatch | null): Analysis {
  const list = candidates([...input.commerce, ...input.ads]);
  const knownBrands = lexicon(BASE_LEXICON.brands);
  const additionalBrands = Object.fromEntries(input.sku.filter(sku => sku.brand && !occurrences(fold(sku.brand), knownBrands).length).map(sku => [sku.brand, [sku.brand]]));
  const brandLexicon = lexicon({ ...BASE_LEXICON.brands, ...additionalBrands }, patchEntriesFor(patch, 'brand'));
  const catLexicon = lexicon({
    ...BASE_LEXICON.categories,
    ...Object.fromEntries(input.sku
      .map(sku => canonicalWith(sku.category, baseCategoryLexicon))
      .filter(value => value && !BASE_LEXICON.categories[value])
      .map(value => [value, [value]])),
  }, patchEntriesFor(patch, 'category'));
  const scenarioLexicon = lexicon(BASE_LEXICON.scenes, patchEntriesFor(patch, 'scene'));
  const featureLexicon = lexicon(BASE_LEXICON.features, patchEntriesFor(patch, 'feature'));
  const modelGroups = new Map<string, Set<string>>();
  for (const sku of input.sku) {
    for (const rawAlias of sku.aliases) {
      const token = fold(rawAlias);
      if (token.length <= 1 || token === fold(sku.id)) continue;
      const owners = modelGroups.get(token) ?? new Set<string>();
      owners.add(sku.id);
      modelGroups.set(token, owners);
    }
  }
  const modelEntries = [...modelGroups.entries()]
    .map(([token, owners]) => ({ token, owners: [...owners] }))
    .sort((a, b) => b.token.length - a.token.length);

  const prepared = list.map(candidate => {
    const catHits = occurrences(candidate.key, catLexicon).filter(item => !item.negative);
    const modelMatch = exactModels(candidate.key, modelEntries);
    return {
      candidate, text: candidate.key, bounds: budget(candidate.key),
      scene: occurrences(candidate.key, scenarioLexicon), brand: occurrences(candidate.key, brandLexicon),
      features: occurrences(candidate.key, featureLexicon), specs: numericSpecs(candidate.key),
      models: modelMatch.owners,
      modelAmbiguous: modelMatch.ambiguous,
      intent: intentHit(candidate.key),
      categories: [...new Set(catHits.map(item => item.label))],
      aiCategoryTerms: collectAiTerms(catHits),
      categoryHints: [...new Set(candidate.evidence.map(row => canonicalWith(row.category, catLexicon)).filter(Boolean))],
    };
  });
  const collator = new Intl.Collator('zh-CN', { numeric: true });
  const statusKeys: Status[] = ['core', 'review', 'excluded'];

  const bySku: SkuResult[] = input.sku.map(sku => {
    const inventory = prepareSku(sku, brandLexicon, catLexicon, scenarioLexicon, featureLexicon);
    const rows: Record<Status, Match[]> = { core: [], review: [], excluded: [] };
    for (const item of prepared) {
      const { candidate } = item;
      const exact = item.models.includes(sku.id);
      const directCategories = item.categories.length ? item.categories : item.categoryHints;
      const skuCategory = !!inventory.cat && directCategories.includes(inventory.cat);
      const ambiguous = directCategories.length > 1 || item.modelAmbiguous;
      const dimensions = [
        sceneHit(item.scene, inventory.scene), priceHit(item.text, sku, item.bounds),
        brandHit(item.brand, inventory.brand),
        specHit([...item.features, ...occurrences(item.text, inventory.custom)], item.specs, inventory, exact),
        item.intent,
      ];
      const conflict = dimensions.find(item => item.status === 'conflict');
      const needsEvidence = dimensions.filter(item => item.status === 'review');
      const qualifying = exact || !!item.bounds || item.scene.length > 0 || item.features.length > 0 || item.specs.length > 0
        || (dimensions[3].status === 'match' && !!dimensions[3].term);
      const score = dimensions.reduce((total, item) => total + item.points, 0);
      const primary = [...dimensions].filter(item => item.status !== 'absent').sort((a, b) =>
        Number(b.status === 'conflict') - Number(a.status === 'conflict') || b.points - a.points)[0]?.dimension ?? 'intent';
      let status: Status = 'review';
      let reason = '';
      if (directCategories.length && inventory.cat && !skuCategory) {
        status = 'excluded'; reason = '品类不符：词表指向' + directCategories.join('、') + '，SKU 属于' + inventory.cat + '。';
      } else if (item.models.length && !exact) {
        status = 'excluded'; reason = '明确指向其他型号。';
      } else if (conflict) {
        status = 'excluded'; reason = conflict.reason;
      } else if ((!skuCategory && !exact) || ambiguous) {
        reason = ambiguous ? '存在多品类或多型号信号，需人工确认。' : '缺少明确的品类或型号对应关系。';
      } else if (!qualifying) {
        reason = '词义较宽，缺少场景、价格、配置或型号等长尾限定。';
      } else if (needsEvidence.length) {
        reason = needsEvidence.map(item => DIMENSIONS.find(dim => dim.key === item.dimension)!.label).join('、') + '待核验。';
      } else if (score >= 60) {
        status = 'core'; reason = '品类或型号已确认，长尾限定可由此 SKU 承接。';
      } else {
        reason = '匹配分低于核心推荐门槛 60。';
      }
      rows[status].push({
        key: candidate.key, keyword: candidate.text, score, primary, status, reason,
        withinScope: skuCategory || exact, dimensions, evidence: candidate.evidence,
        ...(item.aiCategoryTerms.length ? { aiCategoryTerms: item.aiCategoryTerms } : {}),
      });
    }
    const counts = { core: rows.core.length, review: rows.review.length, excluded: rows.excluded.length };
    for (const key of statusKeys) {
      rows[key].sort((a, b) => Number(b.withinScope) - Number(a.withinScope) || b.score - a.score || Number(b.evidence.some(row => row.source !== b.evidence[0].source)) -
        Number(a.evidence.some(row => row.source !== a.evidence[0].source)) || collator.compare(a.keyword, b.keyword));
      rows[key] = rows[key].slice(0, 80);
    }
    return { sku, rows, counts };
  });
  return { candidateCount: list.length, commonCount: list.filter(item => item.sources === 2).length, bySku };
}

export function collectGapKeywords(input: Inputs, analysis: Analysis, limit = 40): string[] {
  const coreKeys = new Set<string>();
  const reviewKeywords = new Map<string, string>();
  for (const skuResult of analysis.bySku) {
    for (const row of skuResult.rows.core) coreKeys.add(row.key);
    for (const row of skuResult.rows.review) {
      if (!reviewKeywords.has(row.key)) reviewKeywords.set(row.key, row.keyword);
    }
  }
  const prioritized: string[] = [];
  for (const [key, keyword] of reviewKeywords) {
    if (!coreKeys.has(key)) prioritized.push(keyword);
    if (prioritized.length >= limit) return prioritized;
  }
  // Fill remaining slots with keywords that have partial absent dimensions
  for (const evidence of [...input.commerce, ...input.ads]) {
    const key = fold(evidence.keyword);
    if (!key || coreKeys.has(key) || reviewKeywords.has(key)) continue;
    reviewKeywords.set(key, evidence.keyword);
    prioritized.push(evidence.keyword);
    if (prioritized.length >= limit) break;
  }
  return prioritized;
}

function exactModels(text: string, entries: { token: string; owners: string[] }[]) {
  const taken: { start: number; end: number }[] = [];
  const ownerSets: Set<string>[] = [];
  for (const { token, owners } of entries) {
    const pureLatin = /^[a-z]+$/.test(token);
    const alnumLatin = !pureLatin && /^[a-z0-9]+$/.test(token);
    let from = 0;
    while (from < text.length) {
      const start = text.indexOf(token, from);
      if (start < 0) break;
      const end = start + token.length;
      from = end;
      if (pureLatin && (/[a-z]/.test(text[start - 1] ?? '') || /[a-z]/.test(text[end] ?? ''))) continue;
      if (alnumLatin && (/[a-z0-9]/.test(text[start - 1] ?? '') || /[a-z0-9]/.test(text[end] ?? ''))) continue;
      if (taken.some(range => start < range.end && end > range.start)) continue;
      if (markedNegative(text, start)) continue;
      taken.push({ start, end });
      ownerSets.push(new Set(owners));
      break;
    }
  }
  if (!ownerSets.length) return { owners: [] as string[], ambiguous: false };
  // 取多次命中别名的交集（如同时命中系列名和某配置专属别名时收敛到该配置）
  let intersection = new Set(ownerSets[0]);
  for (let i = 1; i < ownerSets.length; i++) {
    intersection = new Set([...intersection].filter(id => ownerSets[i].has(id)));
  }
  if (intersection.size > 0) return { owners: [...intersection], ambiguous: false };
  const union = new Set(ownerSets.flatMap(set => [...set]));
  return { owners: [...union], ambiguous: union.size > 1 };
}

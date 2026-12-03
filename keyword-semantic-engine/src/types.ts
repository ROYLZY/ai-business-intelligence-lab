export type Source = 'commerce' | 'ads';
export type Slot = Source | 'sku';
export const SLOT_NAMES: Record<Slot, string> = { commerce: '商智热搜词', ads: '京准通关键词', sku: 'SKU 商品清单' };
export const SLOTS = ['commerce', 'ads', 'sku'] as const;

export type Evidence = {
  source: Source;
  keyword: string;
  category: string;
  period: string;
  scope: string;
  signal: string;
  clicks: number | null;
  orders: number | null;
  orderLabel: string;
  file: string;
  sheet: string;
  row: number;
};

export type Sku = {
  id: string; title: string; category: string; brand: string;
  price: number | null; features: string[]; scenes: string[]; aliases: string[];
};

export type Inputs = { commerce: Evidence[]; ads: Evidence[]; sku: Sku[] };
export type Dimension = 'scene' | 'price' | 'brand' | 'spec' | 'intent';
export type Status = 'core' | 'review' | 'excluded';
export type DimensionStatus = 'match' | 'absent' | 'review' | 'conflict';
export type Hit = {
  dimension: Dimension;
  points: number;
  status: DimensionStatus;
  term: string;
  reason: string;
  aiTerms?: string[];
};
export type Match = {
  key: string; keyword: string; score: number; status: Status; reason: string;
  withinScope: boolean; dimensions: Hit[]; primary: Dimension; evidence: Evidence[];
  aiCategoryTerms?: string[];
};
export type SkuResult = { sku: Sku; counts: Record<Status, number>; rows: Record<Status, Match[]> };
export type Analysis = { candidateCount: number; commonCount: number; bySku: SkuResult[] };

export type LexiconDimension = 'category' | 'brand' | 'scene' | 'feature';
export type LexiconEntrySource = 'ai-live' | 'ai-snapshot' | 'manual';
export type LexiconEntry = {
  id: string;
  dimension: LexiconDimension;
  canonical: string;
  alias: string;
  exampleKeyword: string;
  reason: string;
  source: LexiconEntrySource;
};
export type LexiconPatch = {
  version: 1;
  model: string;
  generatedAt: string;
  entries: LexiconEntry[];
};

export type DiffTransition = {
  skuId: string;
  skuTitle: string;
  keyword: string;
  fromStatus: Status;
  toStatus: Status;
  fromScore: number;
  toScore: number;
};

export type AnalysisDiff = {
  addedCore: number;
  resolvedReview: number;
  scoreIncreased: number;
  transitions: DiffTransition[];
};

export const DIMENSIONS: { key: Dimension; label: string; weight: number; color: string }[] = [
  { key: 'scene', label: '消费场景', weight: 20, color: '#a7cb90' },
  { key: 'price', label: '价格敏感度', weight: 15, color: '#d8b87f' },
  { key: 'brand', label: '品牌偏好', weight: 15, color: '#b6abd6' },
  { key: 'spec', label: '配置需求', weight: 35, color: '#84bccc' },
  { key: 'intent', label: '购买意向', weight: 15, color: '#d3a397' },
];
export const STATUS_LABELS: Record<Status, string> = { core: '核心推荐', review: '待核验', excluded: '已排除' };
export const LEXICON_DIMENSION_LABELS: Record<LexiconDimension, string> = {
  category: '品类',
  brand: '品牌',
  scene: '消费场景',
  feature: '配置卖点',
};

export type BrandRole = 'self' | 'premium' | 'balanced' | 'value' | 'price_war';
export type VerdictType = 'differentiate' | 'head_on' | 'avoid';

export type BrandDimensions = {
  // 产品竞争力三子维 (0-100)
  specRatio: number;      // 配置性能性价比
  featureRarity: number;  // 核心卖点稀缺度
  slotCoverage: number;   // 价格带卡位完整度
  // 品牌溢价三子维 (0-100)
  brandMindshare: number; // 品牌搜索与心智溢价
  highEndMix: number;     // 中高端价位成交占比
  loyaltyMoat: number;    // 口碑与复购护城河
};

export type BarrierProfile = {
  productTech: number;    // 产品与供应链壁垒
  brandEquity: number;    // 品牌心智壁垒
  priceBreadth: number;   // 价位矩阵壁垒
  channelPower: number;   // 京东货架与流量势能
  userRetention: number;  // 复购与口碑壁垒
};

export type BrandInput = {
  id: string;
  name: string;
  shortTag: string;
  role: BrandRole;
  marketShare: number;        // 百分比，例如 14.2
  shareTrend: number;         // 近两季份额变动百分点，例如 +1.4 / -0.8
  avgPrice: number;           // 均价（元）
  dimensions: BrandDimensions;
  barriers: BarrierProfile;
  priceBandSkus: number[];    // 与 Track.priceBands 等长
  featureScores: Record<string, 'lead' | 'parity' | 'gap'>;
};

export type FeatureRow = {
  id: string;
  name: string;
  tier: 'baseline' | 'differentiator';
};

export type TrackDataset = {
  id: string;
  name: string;
  subtitle: string;
  priceBands: string[];
  features: FeatureRow[];
  brands: BrandInput[];
  defaultShockBrandId: string;
  jdContext: {
    heroSpecHighlight: string;
    promoFloorPct: number;
    attackSceneKeywords: string;
    avoidGenericKeywords: string;
  };
  brandContext: {
    positioningShift: string;
    portfolioPruneTarget: string;
    moatPriority: string;
  };
};

export type ModelControls = {
  productWeight: number;      // 20-80，默认 55（品牌权重 = 100 - productWeight）
  shockEnabled: boolean;      // 是否启用竞品冲击假设
  shockBrandId: string;       // 发起冲击的竞品 ID
  shockPriceCutPct: number;   // 降价幅度 0-20，默认 8
};

export type EvaluatedBrand = {
  brand: BrandInput;
  productScore: number;       // 横轴 X (0-100)
  premiumScore: number;       // 纵轴 Y (0-100)
  baseProductScore: number;   // 未受冲击时的 X（用于画位移箭头）
  basePremiumScore: number;   // 未受冲击时的 Y
  compositeScore: number;     // 按权重合成的综合竞争力
  barrierAverage: number;     // 五维壁垒均分
  distanceToSelf: number;     // 与自身品牌的欧氏距离
  verdict: VerdictType;       // 针对该品牌的互动策略 / 自身总定调
  verdictReason: string;
};

export type PriceBandInsight = {
  band: string;
  index: number;
  selfSkus: number;
  totalSkus: number;
  rivalSkus: number;
  tag: 'whitespace' | 'red_ocean' | 'premium_fortress' | 'neutral';
  label: string;
};

export type ActionCard = {
  title: string;
  detail: string;
  metricAnchor: string;
};

export type StrategyAnalysis = {
  track: TrackDataset;
  controls: ModelControls;
  evaluated: EvaluatedBrand[];
  self: EvaluatedBrand;
  nearestRival: EvaluatedBrand;
  whitespaceBox: { xMin: number; xMax: number; yMin: number; yMax: number; label: string };
  priceBands: PriceBandInsight[];
  opportunityBand: PriceBandInsight;
  redOceanBand: PriceBandInsight;
  jdActions: ActionCard[];
  brandActions: ActionCard[];
  quickCounterMove: string;
};

export type CounterMoveScenario = {
  rivalName: string;
  moveType: 'price_cut' | 'new_launch' | 'traffic_blitz';
  intensityPct: number;
  customNote?: string;
};

export type CounterMoveResponse = {
  model: string;
  generatedAt: string;
  source: 'ai-live' | 'ai-snapshot';
  headline: string;
  jdPlaybook: ActionCard[];
  brandPlaybook: ActionCard[];
  guardrailNote: string;
  rejectedCount: number;
  rejectedReasons: string[];
};

export const VERDICT_LABELS: Record<VerdictType, string> = {
  differentiate: '差异化切入',
  head_on: '正面竞争',
  avoid: '避开红海',
};

export const BARRIER_LABELS: Record<keyof BarrierProfile, string> = {
  productTech: '产品与供应链',
  brandEquity: '品牌心智溢价',
  priceBreadth: '价位带覆盖',
  channelPower: '京东货架势能',
  userRetention: '口碑与复购',
};

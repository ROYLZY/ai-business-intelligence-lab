import type { ShockType, StrategyAnalysis } from '../../competitive-intelligence-engine/src/types.ts';
import type { Analysis as KeywordAnalysis, Evidence, Sku } from '../../keyword-semantic-engine/src/types.ts';

export type PresetId = 'proart16-spark' | 'tx7-pro' | 'rog-azoth';
export type PoolId = 'intent_search' | 'discovery' | 'xiaohongshu' | 'retargeting';
export type PlanId = 'coverage' | 'balanced' | 'intent';
export type PressureStage = 'warmup' | 'launch' | 'promo618';
export type DecisionPrinciple = 'roas_first' | 'gmv_first';
export type CampaignFocus = 'flagship_hero' | 'balanced_scale';

export interface AlignmentContract {
  principle: DecisionPrinciple;     // 原则：冲突时优先守 ROAS 底线还是冲 GMV
  focus: CampaignFocus;             // 目标：主攻旗舰高客单标杆还是全盘均衡走量
  reviewWindowDays: number;         // 验收：上线后几天复盘
  maxUnusedPct: number;             // 验收：允许的最大预算溢流未用比例%
}

export interface GuardrailCheck {
  id: string;
  stage: '01 定风向' | '02 查竞品' | '03 控预算' | '04 落词包';
  name: string;
  status: 'pass' | 'warn' | 'block';
  proof: string;
}

export interface RedTeamCase {
  id: string;
  title: string;
  attackDesc: string;
  survived: boolean;
  severity: 'safe' | 'warn' | 'broken';
  baseMetric: string;
  attackedMetric: string;
  impactSummary: string;
  fallbackPlan: string;
}

export interface IndustrySignal {
  id: string;
  title: string;
  source: string;
  date: string;
  summary: string;
  score: number;          // 0-100 综合分
  supports: number;       // 独立证据源数
  reliability: number;    // 0-100 证据可靠度
  hotKeywords: string[];
  counterSignal?: string;
}

export interface ProductLineConfig {
  id: string;
  name: string;
  budgetShare: number;
  capacityShare: number;
  cpcFactor: number;
  cvrFactor: number;
  aovFactor: number;
}

export interface PoolConfig {
  id: PoolId;
  cpc: number;
  firstCvr: number;
  nextCvr: number;
  firstCapacity: number;
  capacity: number;
  aov: number;
}

export interface PlanConfig {
  id: PlanId;
  weights: [number, number, number, number];
}

export interface PressureConfig {
  cpcUp: number;
  cvrDown: number;
  capacityDown: number;
}

export interface CampaignBrief {
  presetId: PresetId;
  campaignName: string;
  budget: number;
  days: number;
  roasFloor: number;
  utilizationFloor: number;
  pressureStage: PressureStage;
  strategyOverride: PlanId | 'auto';
  shockEnabled: boolean;
  shockType: ShockType;
  shockIntensityPct: number;
  adoptAiLexicon: boolean;
  alignment: AlignmentContract;
  customIntelNote: string;
  customSkus: Sku[] | null;
  customKeywords: Evidence[] | null;
  customSkuFileName: string;
  customKeywordFileName: string;
}

export interface Step1IndustryResult {
  trackName: string;
  verdict: 'act_now' | 'pilot' | 'watch';
  verdictLabel: string;
  compositeScore: number;
  independentSupports: number;
  reliabilityScore: number;
  gatesPassed: { score: boolean; supports: boolean; reliability: boolean };
  topSignals: IndustrySignal[];
  summary: string;
  // 传递给下游的硬参数
  handoff: {
    demandCvrBoostPct: number;
    hotTerms: string[];
    rationale: string;
  };
}

export interface Step2CompetitionResult {
  analysis: StrategyAnalysis;
  shockLabel: string;
  // 传递给下游的硬参数
  handoff: {
    extraCpcUpPct: number;
    extraCvrDownPct: number;
    extraCapacityDownPct: number;
    recommendedBias: PlanId;
    opportunityBand: string;
    redOceanBand: string;
    channelHighlights: {
      jd: string;
      douyin: string;
      xiaohongshu: string;
    };
    rationale: string;
  };
}

export interface PoolSimResult {
  id: PoolId;
  planned: number;
  spend: number;
  unused: number;
  clicks: number;
  capacity: number;
  orders: number;
  gmv: number;
  roas: number | null;
  capped: boolean;
  fillPct: number;
}

export interface LineSimResult {
  id: string;
  name: string;
  budget: number;
  spend: number;
  gmv: number;
  roas: number | null;
  stressGmv: number;
  stressRoas: number | null;
  orders: number;
}

export interface PlanEvalRow {
  id: PlanId;
  base: {
    spend: number;
    unused: number;
    clicks: number;
    orders: number;
    gmv: number;
    roas: number | null;
    utilization: number | null;
    pools: PoolSimResult[];
  };
  stress: {
    spend: number;
    unused: number;
    clicks: number;
    orders: number;
    gmv: number;
    roas: number | null;
    utilization: number | null;
    pools: PoolSimResult[];
  };
  lines: LineSimResult[];
  failures: string[];
}

export interface Step3BudgetResult {
  effectivePressure: PressureConfig;
  basePressure: PressureConfig;
  demandCvrBoostPct: number;
  marginalStep: number;
  rows: PlanEvalRow[];
  bestPlanId: PlanId | null;
  activeRow: PlanEvalRow;
  marginalRoas: number | null;
  inflectionBudget: number | null;
  planCaps: { planId: PlanId; budget: number | null }[];
  capSpread: number | null;
  tone: 'good' | 'warn' | 'alert';
  verdictBadge: string;
  verdictHeadline: string;
  verdictAction: string;
  // 传递给 Step 4 的硬参数
  handoff: {
    jdSearchBudget: number;
    jdSearchDailyBudget: number;
    jdSearchClicks: number;
    douyinBudget: number;
    xiaohongshuBudget: number;
    retargetingBudget: number;
    rationale: string;
  };
}

export interface AllocatedKeywordItem {
  skuId: string;
  skuTitle: string;
  keyword: string;
  score: number;
  isAiAssisted: boolean;
  reason: string;
  periodBudget: number;
  dailyBudget: number;
  sourceLabel: string;
}

export interface SkuBudgetAllocation {
  sku: Sku;
  coreCount: number;
  reviewCount: number;
  excludedCount: number;
  allocatedBudget: number;
  dailyBudget: number;
  topKeywords: AllocatedKeywordItem[];
  excludedSamples: { keyword: string; reason: string }[];
}

export interface Step4KeywordResult {
  analysis: KeywordAnalysis;
  baseUniqueCore: number;
  finalUniqueCore: number;
  baseOverlapCore: number;
  finalOverlapCore: number;
  aiEntriesAdopted: number;
  skuAllocations: SkuBudgetAllocation[];
  allAllocatedCore: AllocatedKeywordItem[];
  totalSearchBudget: number;
  negativeGuardCount: number;
  summary: string;
}

export interface PipelineOutput {
  runAt: string;
  brief: CampaignBrief;
  restatement: string;
  ambiguityCheck: string;
  step1: Step1IndustryResult;
  step2: Step2CompetitionResult;
  step3: Step3BudgetResult;
  step4: Step4KeywordResult;
  guardrails: GuardrailCheck[];
  redTeam: RedTeamCase[];
}

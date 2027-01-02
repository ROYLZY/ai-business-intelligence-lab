import { TRACKS as COMPETITIVE_TRACKS } from '../../../competitive-intelligence-engine/src/data/tracks.ts';
import { analyzeCompetition } from '../../../competitive-intelligence-engine/src/model/engine.ts';
import { SHOCK_TYPE_LABELS, VERDICT_LABELS } from '../../../competitive-intelligence-engine/src/types.ts';
import { SNAPSHOT_PATCH } from '../../../keyword-semantic-engine/src/ai-snapshot.ts';
import { analyze as analyzeKeywords } from '../../../keyword-semantic-engine/src/semantics.ts';
import type { Analysis as KeywordAnalysis, Evidence, Sku } from '../../../keyword-semantic-engine/src/types.ts';
import type {
  AllocatedKeywordItem,
  CampaignBrief,
  GuardrailCheck,
  IndustrySignal,
  PipelineOutput,
  PlanId,
  PressureConfig,
  RedTeamCase,
  SkuBudgetAllocation,
  Step1IndustryResult,
  Step2CompetitionResult,
  Step3BudgetResult,
  Step4KeywordResult,
} from '../types.ts';
import {
  DEFAULT_PLANS,
  evaluateBudgetPlans,
  exactMarginalRoas,
  locateOptimalCap,
  marginalStepOf,
  PLAN_LABELS,
  POOL_LABELS,
  simulateScenario,
} from './budget.ts';
import type { BudgetModelInput } from './budget.ts';
import { PRESET_BUNDLES, PRESSURE_STAGES } from './presets.ts';

function fmtWan(value: number): string {
  return value >= 10_000
    ? `¥${(value / 10_000).toFixed(1)} 万`
    : `¥${Math.round(value).toLocaleString('zh-CN')}`;
}

function summarizeOverlap(analysis: KeywordAnalysis): { uniqueCore: number; overlapCore: number } {
  const counts = new Map<string, number>();
  for (const skuRes of analysis.bySku) {
    for (const row of skuRes.rows.core) {
      counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
    }
  }
  let overlapCore = 0;
  for (const c of counts.values()) if (c > 1) overlapCore += 1;
  return { uniqueCore: counts.size, overlapCore };
}

function runStep1Industry(brief: CampaignBrief): Step1IndustryResult {
  const bundle = PRESET_BUNDLES[brief.presetId];
  const signals: IndustrySignal[] = [...bundle.signals];

  const note = brief.customIntelNote.trim();
  if (note.length > 0) {
    const bearish = /下滑|缩水|疲软|库存积压|降价惨烈|观望/.test(note);
    const bullish = /爆发|激增|断货|热搜|暴涨|刚需|小红书|破圈/.test(note);
    const score = bearish ? 68 : bullish ? 90 : 80;
    signals.unshift({
      id: 'sig-custom-intel',
      title: `自定义补充情报：${note.slice(0, 42)}${note.length > 42 ? '…' : ''}`,
      source: '本次战役上传情报',
      date: '实时输入',
      summary: note,
      score,
      supports: 1,
      reliability: 78,
      hotKeywords: note.split(/[，,、\s]+/).filter(t => t.length >= 2 && t.length <= 12).slice(0, 4),
    });
  }

  const compositeScore = Math.round(signals.reduce((s, item) => s + item.score, 0) / signals.length);
  const independentSupports = signals.reduce((s, item) => s + item.supports, 0);
  const reliabilityScore = Math.round(signals.reduce((s, item) => s + item.reliability, 0) / signals.length);
  const gatesPassed = {
    score: compositeScore >= 75,
    supports: independentSupports >= 2,
    reliability: reliabilityScore >= 70,
  };

  const allPassed = gatesPassed.score && gatesPassed.supports && gatesPassed.reliability;
  const verdict = allPassed ? 'act_now' : compositeScore >= 65 ? 'pilot' : 'watch';
  const verdictLabel = verdict === 'act_now' ? '立刻动手' : verdict === 'pilot' ? '小步试点' : '继续观察';
  const demandCvrBoostPct = verdict === 'act_now' ? 4 : verdict === 'pilot' ? 0 : -6;
  const hotTerms = Array.from(new Set(signals.flatMap(s => s.hotKeywords))).slice(0, 6);

  return {
    trackName: bundle.trackName,
    verdict,
    verdictLabel,
    compositeScore,
    independentSupports,
    reliabilityScore,
    gatesPassed,
    topSignals: signals,
    summary: allPassed
      ? `三道门禁全部通过（综合 ${compositeScore} 分 / ${independentSupports} 个独立源 / 可靠度 ${reliabilityScore}），建议立刻切入投放，自动向预算沙盘传递 +${demandCvrBoostPct}% 景气转化增益。`
      : `门禁未全过（综合 ${compositeScore} 分），建议先小预算验证核心卖点，预算沙盘保持保守转化假设（${demandCvrBoostPct}%）。`,
    handoff: {
      demandCvrBoostPct,
      hotTerms,
      rationale: `趋势判定「${verdictLabel}」→ 转化景气修正 ${demandCvrBoostPct >= 0 ? '+' : ''}${demandCvrBoostPct}%`,
    },
  };
}

function runStep2Competition(brief: CampaignBrief): Step2CompetitionResult {
  const bundle = PRESET_BUNDLES[brief.presetId];
  const track = COMPETITIVE_TRACKS.find(t => t.id === bundle.competitionTrackId) ?? COMPETITIVE_TRACKS[0];
  const analysis = analyzeCompetition(track, {
    productWeight: 55,
    shockEnabled: brief.shockEnabled,
    shockType: brief.shockType,
    shockBrandId: track.defaultShockBrandId,
    shockPriceCutPct: brief.shockIntensityPct,
  });

  let extraCpcUpPct = 0;
  let extraCvrDownPct = 0;
  let extraCapacityDownPct = 0;
  if (brief.shockEnabled) {
    if (brief.shockType === 'price_cut') {
      extraCpcUpPct = Math.round(brief.shockIntensityPct * 0.3);
      extraCvrDownPct = Math.round(brief.shockIntensityPct * 0.6);
    } else if (brief.shockType === 'traffic_blitz') {
      extraCpcUpPct = Math.round(brief.shockIntensityPct * 1.1);
      extraCapacityDownPct = Math.round(brief.shockIntensityPct * 0.4);
    } else {
      extraCpcUpPct = Math.round(brief.shockIntensityPct * 0.5);
      extraCvrDownPct = Math.round(brief.shockIntensityPct * 0.4);
      extraCapacityDownPct = Math.round(brief.shockIntensityPct * 0.3);
    }
  }

  const shockTarget = track.brands.find(b => b.id === track.defaultShockBrandId);
  const shockLabel = brief.shockEnabled && shockTarget
    ? `${shockTarget.name} ${SHOCK_TYPE_LABELS[brief.shockType]} ${brief.shockType === 'price_cut' ? '-' : '+'}${brief.shockIntensityPct}%`
    : '基准常态（无突发竞品冲击）';

  const recommendedBias: PlanId = brief.presetId === 'rog-azoth'
    ? 'coverage'
    : brief.shockEnabled && brief.shockType === 'traffic_blitz'
      ? 'coverage'
      : 'balanced';

  const rationale = brief.shockEnabled
    ? `${shockLabel} → 自动叠加沙盘大促压力（CPC +${extraCpcUpPct}% / CVR -${extraCvrDownPct}% / 容量 -${extraCapacityDownPct}%）`
    : `卡位 ${analysis.opportunityBand.band} 空白带、避开 ${analysis.redOceanBand.band} 红海 → 沙盘维持标准大促压力`;

  return {
    analysis,
    shockLabel,
    handoff: {
      extraCpcUpPct,
      extraCvrDownPct,
      extraCapacityDownPct,
      recommendedBias,
      opportunityBand: analysis.opportunityBand.band,
      redOceanBand: analysis.redOceanBand.band,
      channelHighlights: {
        jd: analysis.jdActions[0]?.detail ?? '',
        douyin: analysis.douyinActions[0]?.detail ?? '',
        xiaohongshu: analysis.xiaohongshuActions[0]?.detail ?? '',
      },
      rationale,
    },
  };
}

function buildBudgetInput(
  brief: CampaignBrief,
  step1: Step1IndustryResult,
  step2: Step2CompetitionResult,
): { modelInput: BudgetModelInput; basePressure: PressureConfig; effectivePressure: PressureConfig } {
  const bundle = PRESET_BUNDLES[brief.presetId];
  const stageMeta = PRESSURE_STAGES[brief.pressureStage];
  const basePressure: PressureConfig = { ...stageMeta.pressure };
  const effectivePressure: PressureConfig = {
    cpcUp: Math.min(80, basePressure.cpcUp + step2.handoff.extraCpcUpPct),
    cvrDown: Math.min(60, basePressure.cvrDown + step2.handoff.extraCvrDownPct),
    capacityDown: Math.min(60, basePressure.capacityDown + step2.handoff.extraCapacityDownPct),
  };

  const modelInput: BudgetModelInput = {
    budget: Math.max(0, brief.budget),
    referenceBudget: bundle.referenceBudget,
    days: brief.days,
    roasFloor: brief.roasFloor,
    utilizationFloor: Math.max(brief.utilizationFloor, 100 - brief.alignment.maxUnusedPct),
    cpcInflation: bundle.cpcInflation,
    demandCvrBoostPct: step1.handoff.demandCvrBoostPct,
    pressure: effectivePressure,
    lines: bundle.lines,
    pools: bundle.pools,
    plans: DEFAULT_PLANS,
  };
  return { modelInput, basePressure, effectivePressure };
}

function runStep3Budget(
  brief: CampaignBrief,
  step1: Step1IndustryResult,
  step2: Step2CompetitionResult,
): { result: Step3BudgetResult; modelInput: BudgetModelInput } {
  const bundle = PRESET_BUNDLES[brief.presetId];
  const { modelInput, basePressure, effectivePressure } = buildBudgetInput(brief, step1, step2);
  const { rows, bestPlanId } = evaluateBudgetPlans(modelInput);

  // 根据土豆姐 3 问对齐「原则（roas_first vs gmv_first）」决定自动选择逻辑
  let autoChosen: PlanId = bestPlanId ?? 'balanced';
  if (!bestPlanId) {
    if (brief.alignment.principle === 'roas_first') {
      autoChosen = [...rows].sort((a, b) => (b.stress.roas ?? 0) - (a.stress.roas ?? 0))[0]?.id ?? 'balanced';
    } else {
      autoChosen = [...rows].sort((a, b) => b.base.gmv - a.base.gmv)[0]?.id ?? 'coverage';
    }
  } else if (brief.alignment.principle === 'gmv_first') {
    const eligible = rows.filter(r => r.failures.length === 0);
    autoChosen = [...eligible].sort((a, b) => b.base.gmv - a.base.gmv)[0]?.id ?? bestPlanId;
  }

  const chosenId: PlanId = brief.strategyOverride !== 'auto' ? brief.strategyOverride : autoChosen;
  const activeRow = rows.find(r => r.id === chosenId) ?? rows[1];
  const activePlan = DEFAULT_PLANS.find(p => p.id === activeRow.id) ?? DEFAULT_PLANS[1];
  const marginalStep = marginalStepOf(bundle.referenceBudget);
  const mRoas = exactMarginalRoas(modelInput, activePlan, 'base');
  const inflectionBudget = locateOptimalCap(modelInput, activeRow.id);

  const planCaps = DEFAULT_PLANS.map(p => ({
    planId: p.id,
    budget: locateOptimalCap(modelInput, p.id),
  }));
  const validCaps = planCaps.map(c => c.budget).filter((v): v is number => v !== null);
  const capSpread = validCaps.length >= 2 ? Math.max(...validCaps) - Math.min(...validCaps) : null;

  const searchPool = activeRow.base.pools.find(p => p.id === 'intent_search')!;
  const douyinPool = activeRow.base.pools.find(p => p.id === 'discovery')!;
  const xhsPool = activeRow.base.pools.find(p => p.id === 'xiaohongshu')!;
  const retargetPool = activeRow.base.pools.find(p => p.id === 'retargeting')!;

  let tone: Step3BudgetResult['tone'] = 'good';
  let verdictBadge = '稳健可投';
  let verdictHeadline = `当前 ${fmtWan(brief.budget)} 推荐「${PLAN_LABELS[activeRow.id]}」：再多加 1 万预计换回 ${mRoas !== null ? fmtWan(mRoas * marginalStep) : '—'}（边际 ROI ${mRoas?.toFixed(2) ?? '—'}×）。`;
  let verdictAction = inflectionBudget && inflectionBudget > brief.budget + marginalStep
    ? `距离建议封顶拐点（${fmtWan(inflectionBudget)}）仍有 ${fmtWan(inflectionBudget - brief.budget)} 加投空间；三套打法封顶上限差 ${capSpread ? fmtWan(capSpread) : '—'}。`
    : '当前预算已贴近效率最优点，建议锁盘观察转化，不盲目大幅追加。';

  if (activeRow.failures.length > 0) {
    tone = 'alert';
    verdictBadge = '触碰大促底线';
    verdictHeadline = `「${PLAN_LABELS[activeRow.id]}」叠加竞品压力后未通过底线（${activeRow.failures.join('、')}）。`;
    verdictAction = bestPlanId && bestPlanId !== activeRow.id
      ? `建议切换为「${PLAN_LABELS[bestPlanId]}」，或将总预算回调至 ${inflectionBudget ? fmtWan(inflectionBudget) : '安全区间'}。`
      : '建议压缩预算至拐点以内，或降低高竞争大词出价。';
  } else if (mRoas !== null && mRoas < brief.roasFloor) {
    tone = 'alert';
    verdictBadge = '已过划算拐点';
    verdictHeadline = `当前 ${fmtWan(brief.budget)} 已过效率拐点：再加 1 万仅换回 ${fmtWan(mRoas * marginalStep)}（边际 ROI ${mRoas.toFixed(2)}× < ${brief.roasFloor}× 底线）。`;
    verdictAction = inflectionBudget
      ? `建议回调至 ${fmtWan(inflectionBudget)} 封顶，或把增量切向「抖音拓新 + 小红书种草」。`
      : '建议立刻封顶止投，增量转向站外内容种草。';
  } else if (searchPool.capped || searchPool.fillPct >= 85) {
    tone = 'warn';
    verdictBadge = '搜索池接近吃满';
    verdictHeadline = `京东精准搜索容量已用 ${searchPool.fillPct}%，继续加码站内搜索会明显推高 CPC。`;
    verdictAction = '建议将增量优先配置给小红书种草与抖音内容拓新，京东侧死守核心高意图词包。';
  }

  return {
    modelInput,
    result: {
      effectivePressure,
      basePressure,
      demandCvrBoostPct: step1.handoff.demandCvrBoostPct,
      marginalStep,
      rows,
      bestPlanId,
      activeRow,
      marginalRoas: mRoas,
      inflectionBudget,
      planCaps,
      capSpread,
      tone,
      verdictBadge,
      verdictHeadline,
      verdictAction,
      handoff: {
        jdSearchBudget: Math.round(searchPool.planned),
        jdSearchDailyBudget: Math.round(searchPool.planned / Math.max(1, brief.days)),
        jdSearchClicks: Math.round(searchPool.clicks),
        douyinBudget: Math.round(douyinPool.planned),
        xiaohongshuBudget: Math.round(xhsPool.planned),
        retargetingBudget: Math.round(retargetPool.planned),
        rationale: `京东精准搜索分配 ${fmtWan(searchPool.planned)}（日均 ${fmtWan(searchPool.planned / Math.max(1, brief.days))}）→ 自动拆解至各 SKU 核心投放词包`,
      },
    },
  };
}

function runStep4Keywords(brief: CampaignBrief, step3: Step3BudgetResult): Step4KeywordResult {
  const bundle = PRESET_BUNDLES[brief.presetId];
  const skus = brief.customSkus && brief.customSkus.length > 0 ? brief.customSkus : bundle.skus;
  const commerce = brief.customKeywords && brief.customKeywords.length > 0
    ? brief.customKeywords.filter(e => e.source === 'commerce')
    : bundle.commerceKeywords;
  const ads = brief.customKeywords && brief.customKeywords.length > 0
    ? brief.customKeywords.filter(e => e.source === 'ads')
    : bundle.adsKeywords;

  const inputs = {
    sku: skus,
    commerce: commerce.length > 0 ? commerce : ads,
    ads: ads.length > 0 ? ads : commerce,
  };

  const baseAnalysis = analyzeKeywords(inputs, null);
  const usePatch = brief.adoptAiLexicon && brief.presetId === 'proart16-spark' && !brief.customKeywords;
  const finalAnalysis = usePatch ? analyzeKeywords(inputs, SNAPSHOT_PATCH) : baseAnalysis;

  const baseStats = summarizeOverlap(baseAnalysis);
  const finalStats = summarizeOverlap(finalAnalysis);

  const totalSearchBudget = step3.handoff.jdSearchBudget;
  // 根据土豆姐 3 问对齐「目标（flagship_hero vs balanced_scale）」决定旗舰高客单 SKU 加权倾斜
  const maxSkuPrice = Math.max(...finalAnalysis.bySku.map(item => item.sku.price ?? 0));
  const skuScoreTotals = finalAnalysis.bySku.map(item => {
    const raw = item.rows.core.reduce((sum, row) => sum + Math.max(1, row.score), 0);
    const isFlagship = brief.alignment.focus === 'flagship_hero'
      && finalAnalysis.bySku.length > 1
      && (item.sku.price ?? 0) >= maxSkuPrice
      && maxSkuPrice > 0;
    return isFlagship ? raw * 1.25 : raw;
  });
  const grandScoreSum = skuScoreTotals.reduce((a, b) => a + b, 0);

  let remainingBudget = totalSearchBudget;
  const skuAllocations: SkuBudgetAllocation[] = finalAnalysis.bySku.map((item, skuIdx) => {
    const isLast = skuIdx === finalAnalysis.bySku.length - 1;
    const share = grandScoreSum > 0
      ? skuScoreTotals[skuIdx] / grandScoreSum
      : 1 / Math.max(1, finalAnalysis.bySku.length);
    const allocatedBudget = isLast
      ? Math.max(0, remainingBudget)
      : Math.round(totalSearchBudget * share);
    remainingBudget -= allocatedBudget;

    const coreRows = item.rows.core;
    const coreSum = coreRows.reduce((s, r) => s + Math.max(1, r.score), 0);
    let kwRemaining = allocatedBudget;
    const topKeywords: AllocatedKeywordItem[] = coreRows.map((row, idx) => {
      const lastKw = idx === coreRows.length - 1;
      const periodBudget = lastKw
        ? Math.max(0, kwRemaining)
        : coreSum > 0
          ? Math.round((allocatedBudget * row.score) / coreSum)
          : 0;
      kwRemaining -= periodBudget;
      const present = new Set(row.evidence.map(e => e.source));
      const sourceLabel = present.size > 1 ? '双来源' : present.has('commerce') ? '商智' : '京准通';
      const isAiAssisted = Boolean(row.aiCategoryTerms?.length) || row.dimensions.some(d => Boolean(d.aiTerms?.length));
      return {
        skuId: item.sku.id,
        skuTitle: item.sku.title,
        keyword: row.keyword,
        score: row.score,
        isAiAssisted,
        reason: row.reason,
        periodBudget,
        dailyBudget: Math.round(periodBudget / Math.max(1, brief.days)),
        sourceLabel,
      };
    });

    return {
      sku: item.sku,
      coreCount: item.counts.core,
      reviewCount: item.counts.review,
      excludedCount: item.counts.excluded,
      allocatedBudget,
      dailyBudget: Math.round(allocatedBudget / Math.max(1, brief.days)),
      topKeywords,
      excludedSamples: item.rows.excluded.slice(0, 6).map(r => ({ keyword: r.keyword, reason: r.reason })),
    };
  });

  const allAllocatedCore = skuAllocations.flatMap(s => s.topKeywords);
  const negativeGuardCount = skuAllocations.reduce((s, a) => s + a.excludedCount, 0);

  const overlapNote = finalAnalysis.bySku.length > 1
    ? `多 SKU 去重覆盖 ${baseStats.uniqueCore} → ${finalStats.uniqueCore} 词，跨 SKU 重叠 ${baseStats.overlapCore} → ${finalStats.overlapCore} 词`
    : `共筛选 ${finalStats.uniqueCore} 条高意图核心词`;
  const focusNote = brief.alignment.focus === 'flagship_hero' && skuAllocations.length > 1
    ? '（按对齐目标向高客单旗舰 SKU 加权倾斜 +25%）'
    : '（按全盘均衡走量自然分配）';

  return {
    analysis: finalAnalysis,
    baseUniqueCore: baseStats.uniqueCore,
    finalUniqueCore: finalStats.uniqueCore,
    baseOverlapCore: baseStats.overlapCore,
    finalOverlapCore: finalStats.overlapCore,
    aiEntriesAdopted: usePatch ? SNAPSHOT_PATCH.entries.length : 0,
    skuAllocations,
    allAllocatedCore,
    totalSearchBudget,
    negativeGuardCount,
    summary: `已承接京东搜索预算 ${fmtWan(totalSearchBudget)} 并拆解至 ${skuAllocations.length} 款 SKU${focusNote}；${overlapNote}，拦截 ${negativeGuardCount} 条互斥/冲突词。`,
  };
}

function buildRestatement(brief: CampaignBrief, step2: Step2CompetitionResult, step3: Step3BudgetResult): {
  restatement: string;
  ambiguityCheck: string;
} {
  const principleText = brief.alignment.principle === 'roas_first'
    ? `冲突时优先守住大促 ROAS ≥ ${brief.roasFloor}× 红线`
    : `冲突时优先冲刺 GMV 规模、容忍短期效率波动`;
  const focusText = brief.alignment.focus === 'flagship_hero'
    ? '预算向高客单旗舰标杆倾斜（+25% 搜索词权重）'
    : '多 SKU 全盘均衡走量';
  const restatement = `已对齐本次「${brief.campaignName}」作战契约：总盘 ${fmtWan(brief.budget)} / ${brief.days} 天，主攻 ${step2.handoff.opportunityBand} 空白带；${principleText}，${focusText}；上线 ${brief.alignment.reviewWindowDays} 天后按「大促 ROAS ≥ ${brief.roasFloor}× 且预算溢流 ≤ ${brief.alignment.maxUnusedPct}%」验收。`;
  const ambiguityCheck = step3.inflectionBudget && brief.budget > step3.inflectionBudget
    ? `歧义预警：你当前输入的 ${fmtWan(brief.budget)} 已超过 1 万元边际拐点（${fmtWan(step3.inflectionBudget)}），在「冲规模」与「守底线」间存在直接张力，建议先跑一次红队搞崩测试确认抗压极限。`
    : `边界确认：模型归因 GMV 属于站内/内容模拟归因口径，与财务全店净增量存在差异；${brief.alignment.reviewWindowDays} 天复盘时建议对照真实净成交校验。`;
  return { restatement, ambiguityCheck };
}

function buildGuardrails(
  brief: CampaignBrief,
  step1: Step1IndustryResult,
  step2: Step2CompetitionResult,
  step3: Step3BudgetResult,
  step4: Step4KeywordResult,
): GuardrailCheck[] {
  const unusedPct = step3.activeRow.stress.utilization !== null
    ? Math.round((1 - step3.activeRow.stress.utilization) * 100)
    : 100;
  const searchPool = step3.activeRow.base.pools.find(p => p.id === 'intent_search')!;
  const stressRoas = step3.activeRow.stress.roas;

  return [
    {
      id: 'g-trend',
      stage: '01 定风向',
      name: '行业三道准入门禁（≥75分 / ≥2源 / ≥70可靠）',
      status: step1.verdict === 'act_now' ? 'pass' : 'warn',
      proof: `实测 ${step1.compositeScore} 分 / ${step1.independentSupports} 独立源 / 可靠度 ${step1.reliabilityScore}`,
    },
    {
      id: 'g-redocean',
      stage: '02 查竞品',
      name: '红海价格战避让门禁',
      status: step2.handoff.opportunityBand !== step2.handoff.redOceanBand ? 'pass' : 'warn',
      proof: `主推锁定 ${step2.handoff.opportunityBand}，已规避竞品扎堆的 ${step2.handoff.redOceanBand} 红海带`,
    },
    {
      id: 'g-roas',
      stage: '03 控预算',
      name: `大促 ROAS 底线（≥ ${brief.roasFloor}×）与溢流上限（≤ ${brief.alignment.maxUnusedPct}%）`,
      status: stressRoas !== null && stressRoas >= brief.roasFloor && unusedPct <= brief.alignment.maxUnusedPct
        ? 'pass'
        : stressRoas !== null && stressRoas >= brief.roasFloor
          ? 'warn'
          : 'block',
      proof: `大促实测 ROAS ${stressRoas?.toFixed(2) ?? '—'}× · 预算溢流 ${unusedPct}%`,
    },
    {
      id: 'g-marginal',
      stage: '03 控预算',
      name: '精确 1 万元边际防过投门禁',
      status: step3.marginalRoas !== null && step3.marginalRoas >= brief.roasFloor ? 'pass' : 'block',
      proof: `再加 1 万边际 ROI ${step3.marginalRoas?.toFixed(2) ?? '—'}×（建议封顶 ${step3.inflectionBudget ? fmtWan(step3.inflectionBudget) : '—'}）`,
    },
    {
      id: 'g-searchcap',
      stage: '03 控预算',
      name: '京东精准搜索池容量防触顶门禁',
      status: searchPool.capped ? 'block' : searchPool.fillPct >= 85 ? 'warn' : 'pass',
      proof: `搜索池已消耗 ${searchPool.fillPct}%（计划 ${fmtWan(searchPool.planned)}）`,
    },
    {
      id: 'g-lexicon',
      stage: '04 落词包',
      name: '规格互斥与 AI 反幻觉硬拦截',
      status: 'pass',
      proof: `已硬拦截 ${step4.negativeGuardCount} 条冲突/互斥词，去重覆盖 ${step4.finalUniqueCore} 词（跨 SKU 重叠 ${step4.finalOverlapCore}）`,
    },
  ];
}

function runRedTeamSuite(
  brief: CampaignBrief,
  modelInput: BudgetModelInput,
  step3: Step3BudgetResult,
): RedTeamCase[] {
  const activePlan = DEFAULT_PLANS.find(p => p.id === step3.activeRow.id) ?? DEFAULT_PLANS[1];
  const baseStressRoas = step3.activeRow.stress.roas ?? 0;
  const baseStressGmv = step3.activeRow.stress.gmv;
  const floor = brief.roasFloor;

  // 攻击 1：头号竞品突袭降价 -15%（压低转化 -12%，拉高 CPC +6%）
  const attack1Input: BudgetModelInput = {
    ...modelInput,
    pressure: {
      cpcUp: modelInput.pressure.cpcUp + 6,
      cvrDown: Math.min(65, modelInput.pressure.cvrDown + 12),
      capacityDown: modelInput.pressure.capacityDown,
    },
  };
  const r1 = simulateScenario(attack1Input, activePlan, 'stress');
  const r1Roas = r1.roas ?? 0;
  const r1Ok = r1Roas >= floor;

  // 攻击 2：618 极端竞价通胀（CPC +45%、转化 -30%、容量 -25%）
  const attack2Input: BudgetModelInput = {
    ...modelInput,
    pressure: { cpcUp: 45, cvrDown: 30, capacityDown: 25 },
  };
  const r2 = simulateScenario(attack2Input, activePlan, 'stress');
  const r2Roas = r2.roas ?? 0;
  const r2Cap = locateOptimalCap(attack2Input, activePlan.id);
  const r2Ok = r2Roas >= floor;

  // 攻击 3：京东精准搜索池流量腰斩（搜索容量 -40%）
  const attack3Input: BudgetModelInput = {
    ...modelInput,
    pools: modelInput.pools.map(p => p.id === 'intent_search'
      ? { ...p, firstCapacity: Math.round(p.firstCapacity * 0.6), capacity: Math.round(p.capacity * 0.6) }
      : p),
  };
  const r3 = simulateScenario(attack3Input, activePlan, 'base');
  const r3UnusedPct = modelInput.budget > 0 ? Math.round((r3.unused / modelInput.budget) * 100) : 0;
  const r3Ok = r3UnusedPct <= brief.alignment.maxUnusedPct;

  // 攻击 4：冲动盲目加预算 +35% 过投测试
  const boostedBudget = Math.round((modelInput.budget * 1.35) / 10_000) * 10_000;
  const attack4Input: BudgetModelInput = { ...modelInput, budget: boostedBudget };
  const r4Marginal = exactMarginalRoas(attack4Input, activePlan, 'base') ?? 0;
  const r4Ok = r4Marginal >= floor;

  return [
    {
      id: 'rt-price-war',
      title: '红队拷打 1｜头号竞品突袭降价 -15%',
      attackDesc: '叠加转化下滑 -12% 与点击成本 +6% 冲击当前方案',
      survived: r1Ok,
      severity: r1Ok ? 'safe' : r1Roas >= floor * 0.85 ? 'warn' : 'broken',
      baseMetric: `大促 ROAS ${baseStressRoas.toFixed(2)}×`,
      attackedMetric: `遭袭 ROAS ${r1Roas.toFixed(2)}×`,
      impactSummary: `大促归因 GMV 预计回落 ${fmtWan(Math.max(0, baseStressGmv - r1.gmv))}，${r1Ok ? '仍在底线之上' : `已跌破 ${floor}× 红线`}`,
      fallbackPlan: '坚守高潜空白带不盲目跟降，改用 12 期免息 + 官方延保对冲，并把预算从大词切向小红书真实对比测评。',
    },
    {
      id: 'rt-cpc-spike',
      title: '红队拷打 2｜大促极端竞价通胀（CPC +45% / 转化 -30%）',
      attackDesc: '模拟头部品牌全线猛砸大促展位引发的极端流量通胀',
      survived: r2Ok,
      severity: r2Ok ? 'safe' : 'broken',
      baseMetric: `底线 ${floor.toFixed(1)}×`,
      attackedMetric: `极端 ROAS ${r2Roas.toFixed(2)}×`,
      impactSummary: r2Ok
        ? '极端通胀下整盘仍未击穿底线，具备强抗压安全垫'
        : `方案在此极端工况下击穿 ${floor}× 底线（需紧急控盘至 ${r2Cap ? fmtWan(r2Cap) : '低水位'}）`,
      fallbackPlan: '立刻触发 Step 4 否定泛词清单停投高价大词，将预算收缩至高意图长尾词与再营销回捞。',
    },
    {
      id: 'rt-search-drop',
      title: '红队拷打 3｜京东精准搜索流量腰斩（-40%）',
      attackDesc: '模拟品类自然搜词热度突降，测试搜索池触顶造成的预算浪费',
      survived: r3Ok,
      severity: r3Ok ? 'safe' : r3UnusedPct <= 20 ? 'warn' : 'broken',
      baseMetric: `约定溢流 ≤ ${brief.alignment.maxUnusedPct}%`,
      attackedMetric: `实测溢流 ${r3UnusedPct}%（${fmtWan(r3.unused)}）`,
      impactSummary: r3Ok
        ? `仅产生 ${fmtWan(r3.unused)} 溢流，未突破约定上限`
        : `将有 ${fmtWan(r3.unused)} 搜索预算花不出去陷入空转，突破 ${brief.alignment.maxUnusedPct}% 验收红线`,
      fallbackPlan: '一键切换「覆盖优先」配方（抖音 38% + 小红书 27%），把站内溢出预算转入站外种草扩充搜索蓄水池。',
    },
    {
      id: 'rt-overbudget',
      title: '红队拷打 4｜盲目追加预算 +35%（拉至 ' + fmtWan(boostedBudget) + '）',
      attackDesc: '检验老板临时加码 35% 预算时，最后一万元究竟赚不赚钱',
      survived: r4Ok,
      severity: r4Ok ? 'safe' : 'broken',
      baseMetric: `当前 1万边际 ${step3.marginalRoas?.toFixed(2) ?? '—'}×`,
      attackedMetric: `加码后 1万边际 ${r4Marginal.toFixed(2)}×`,
      impactSummary: r4Ok
        ? '追加 35% 后边际回报仍高于底线，说明赛道仍处红利扩张期'
        : `追加 35% 后每多花 1 万仅换回 ${fmtWan(r4Marginal * 10_000)}，已跌穿 ${floor}× 盈亏底线，纯属花冤枉钱`,
      fallbackPlan: `严守建议封顶拐点 ${step3.inflectionBudget ? fmtWan(step3.inflectionBudget) : '安全水位'}，多余预算转投新拓品线或留存至大促爆发日。`,
    },
  ];
}

export function runFullPipeline(brief: CampaignBrief): PipelineOutput {
  const step1 = runStep1Industry(brief);
  const step2 = runStep2Competition(brief);
  const { result: step3, modelInput } = runStep3Budget(brief, step1, step2);
  const step4 = runStep4Keywords(brief, step3);
  const { restatement, ambiguityCheck } = buildRestatement(brief, step2, step3);
  const guardrails = buildGuardrails(brief, step1, step2, step3, step4);
  const redTeam = runRedTeamSuite(brief, modelInput, step3);

  return {
    runAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    brief,
    restatement,
    ambiguityCheck,
    step1,
    step2,
    step3,
    step4,
    guardrails,
    redTeam,
  };
}

export function parseUploadedSkusCsv(text: string): Sku[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const skus: Sku[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    const [id, title, category, brand, priceStr, featStr, sceneStr] = cols;
    if (!id || !title) continue;
    const price = Number(priceStr);
    skus.push({
      id,
      title,
      category: category || '笔记本电脑',
      brand: brand || '华硕',
      price: Number.isFinite(price) && price > 0 ? price : null,
      features: featStr ? featStr.split(/[;；/]/).map(s => s.trim()).filter(Boolean) : [],
      scenes: sceneStr ? sceneStr.split(/[;；/]/).map(s => s.trim()).filter(Boolean) : [],
      aliases: [],
    });
  }
  return skus;
}

export function parseUploadedKeywordsCsv(text: string, filename: string): Evidence[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const rows: Evidence[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    const [srcRaw, keyword, signal, clicksStr, ordersStr] = cols;
    if (!keyword) continue;
    const source: Evidence['source'] = /京准通|广告|ads/i.test(srcRaw) ? 'ads' : 'commerce';
    const clicks = Number(clicksStr);
    const orders = Number(ordersStr);
    rows.push({
      source,
      keyword,
      category: '上传词表',
      period: '本次导入',
      scope: '本地需求包',
      signal: signal || '导入词',
      clicks: Number.isFinite(clicks) && clicks > 0 ? clicks : null,
      orders: Number.isFinite(orders) && orders >= 0 && ordersStr !== '' ? orders : null,
      orderLabel: ordersStr ? '参考订单' : '',
      file: filename,
      sheet: 'CSV',
      row: i + 1,
    });
  }
  return rows;
}

export function buildMasterMarkdown(out: PipelineOutput): string {
  const { brief, step1, step2, step3, step4, guardrails, redTeam } = out;
  const active = step3.activeRow;
  const statusMark = (s: GuardrailCheck['status']) => s === 'pass' ? '通过' : s === 'warn' ? '预警' : '拦截';
  const lines: string[] = [
    `# Meridian · 经纬｜全域营销一站式作战方案`,
    '',
    `- **战役名称**：${brief.campaignName}`,
    `- **推演时间**：${out.runAt}（全链路确定性引擎可复算）`,
    `- **需求复述契约**：${out.restatement}`,
    `- **边界与歧义提示**：${out.ambiguityCheck}`,
    '',
    `## 总执行摘要（四步闭环联动链）`,
    `1. **01 定风向**：${step1.verdictLabel}（综合分 ${step1.compositeScore} / 独立源 ${step1.independentSupports} / 可靠度 ${step1.reliabilityScore}）→ ${step1.handoff.rationale}`,
    `2. **02 查竞品**：自身定调「${VERDICT_LABELS[step2.analysis.self.verdict]}」，主攻 **${step2.handoff.opportunityBand}** 空白带、避开 **${step2.handoff.redOceanBand}** 红海 → ${step2.handoff.rationale}`,
    `3. **03 控预算**：优选 **${PLAN_LABELS[active.id]}**，平时归因 GMV ${fmtWan(active.base.gmv)}（ROAS ${active.base.roas?.toFixed(2) ?? '—'}×），大促压力 ROAS ${active.stress.roas?.toFixed(2) ?? '—'}×；精确再加 1 万边际 ROI ${step3.marginalRoas?.toFixed(2) ?? '—'}×，建议封顶 **${step3.inflectionBudget ? fmtWan(step3.inflectionBudget) : '—'}** → ${step3.handoff.rationale}`,
    `4. **04 落词包**：${step4.summary}`,
    '',
    `## 一、经营风控硬门禁审计账单`,
    `| 环节 | 门禁规则 | 状态 | 实证依据 |`,
    `| --- | --- | --- | --- |`,
    ...guardrails.map(g => `| ${g.stage} | ${g.name} | ${statusMark(g.status)} | ${g.proof} |`),
    '',
    `## 二、红队搞崩极限抗压实证`,
    `| 红队拷打场景 | 基准口径 | 极限压测结果 | 生存判定 | 应急底牌 |`,
    `| --- | --- | --- | --- | --- |`,
    ...redTeam.map(r => `| ${r.title} | ${r.baseMetric} | ${r.attackedMetric} | ${r.survived ? '扛住底线' : '触发击穿'} | ${r.fallbackPlan} |`),
    '',
    `## 三、四池分账与三策略封顶对比`,
    `| 流量池 | 计划分账 | 预计消耗 | 容量已用 | 平时归因 GMV | 平时 ROAS |`,
    `| --- | ---: | ---: | ---: | ---: | ---: |`,
    ...active.base.pools.map(p => `| ${POOL_LABELS[p.id]} | ${fmtWan(p.planned)} | ${fmtWan(p.spend)} | ${p.fillPct}% | ${fmtWan(p.gmv)} | ${p.roas?.toFixed(2) ?? '—'}× |`),
    '',
    `- **三套打法封顶预算上限**：${step3.planCaps.map(c => `${PLAN_LABELS[c.planId]} ${c.budget ? fmtWan(c.budget) : '—'}`).join(' / ')}${step3.capSpread ? `（**策略上限差 ${fmtWan(step3.capSpread)}**）` : ''}`,
    '',
    `## 四、分 SKU 京东搜索预算拆解与核心词包`,
    `| SKU ID | 商品名称 | 核心词数 | 分配搜索预算 | 日均预算 | 拦截冲突词 |`,
    `| --- | --- | ---: | ---: | ---: | ---: |`,
    ...step4.skuAllocations.map(a => `| ${a.sku.id} | ${a.sku.title} | ${a.coreCount} | ${fmtWan(a.allocatedBudget)} | ${fmtWan(a.dailyBudget)} | ${a.excludedCount} |`),
    '',
    `### 核心推荐投放词 Top 15（已自动拆算单词建议预算）`,
    `| SKU | 核心长尾词 | 适配分 | 周期建议预算 | 日均预算 | 来源 / AI 溯源 |`,
    `| --- | --- | ---: | ---: | ---: | --- |`,
    ...step4.allAllocatedCore.slice(0, 15).map(k => `| ${k.skuId} | ${k.keyword} | ${k.score} | ¥${k.periodBudget.toLocaleString('zh-CN')} | ¥${k.dailyBudget.toLocaleString('zh-CN')} | ${k.sourceLabel}${k.isAiAssisted ? ' + AI 词条' : ''} |`),
  ];
  return lines.join('\n') + '\n';
}

export function buildAllocatedKeywordsCsv(out: PipelineOutput): string {
  const esc = (v: string | number) => {
    const s = String(v);
    const safe = /^[\s]*[=+\-@]/.test(s) ? "'" + s : s;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const header = ['SKU ID', '商品名称', '核心长尾词', '五维适配分', '周期建议预算(元)', '日均建议预算(元)', '词表来源', 'AI补词溯源', '入选理由'];
  const rows = out.step4.allAllocatedCore.map(item => [
    item.skuId,
    item.skuTitle,
    item.keyword,
    item.score,
    item.periodBudget,
    item.dailyBudget,
    item.sourceLabel,
    item.isAiAssisted ? 'AI 词典增强' : '基础规则',
    item.reason,
  ]);
  return '\uFEFF' + [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
}

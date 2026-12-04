import type { CounterMoveResponse, CounterMoveScenario, StrategyAnalysis } from '../types.ts';

export function buildSnapshotCounterMove(
  analysis: StrategyAnalysis,
  scenario: CounterMoveScenario,
): CounterMoveResponse {
  const band = analysis.opportunityBand.band;
  const redBand = analysis.redOceanBand.band;
  const rival = scenario.rivalName;
  const pct = scenario.intensityPct;

  if (scenario.moveType === 'new_launch') {
    return {
      model: 'gemini-4-hydrogen',
      generatedAt: '2026-12-04',
      source: 'ai-snapshot',
      headline: `应对 ${rival} 在 ${band} 推新品：用确定性现货与场景卖点拦截首波种草流量`,
      jdPlaybook: [
        {
          title: '1. 京准通抢占新品对照搜索词',
          detail: `在 ${rival} 预售 7 天窗口期，于京准通搜索池定向投放「${analysis.track.jdContext.attackSceneKeywords}」及竞品对比词，承接犹豫期比价流量。`,
          metricAnchor: `${band} · 对比词 CTR / CVR`,
        },
        {
          title: '2. 商详前两屏突出现货与差异卖点',
          detail: `强化「${analysis.track.jdContext.heroSpecHighlight}」与京东次日达现货优势，用真机实测对比卡拦截 ${rival} 预售等待期订单。`,
          metricAnchor: '商详转化率 +0.4pp',
        },
        {
          title: '3. 守住毛利线，用权益包对冲首发赠品',
          detail: `不跟随降价至 ${redBand}，以官方延保或核心配件组合提升感知价值，促销直降严控在 ${analysis.track.jdContext.promoFloorPct}% 以内。`,
          metricAnchor: `直降 ≤ ${analysis.track.jdContext.promoFloorPct}%`,
        },
      ],
      brandPlaybook: [
        {
          title: '1. 加速心智错位，避免陷入同参数比拼',
          detail: `${analysis.track.brandContext.positioningShift}，将用户关注点从单点硬件拉回整机高频使用体验。`,
          metricAnchor: `品牌溢价 ${analysis.self.premiumScore} → 60+`,
        },
        {
          title: '2. 提前规划下一代 SKU 卖点代差',
          detail: `针对 ${rival} 新品短板提前锁定供应链差异化组件，在下一大促窗口巩固 ${band} 主力梯队。`,
          metricAnchor: `主力空白带 ${band}`,
        },
      ],
      guardrailNote: '预录快照基于当前赛道模型参数生成；本机配置 GEMINI_API_KEY 后可对自定义竞品情报实时推演。',
      rejectedCount: 1,
      rejectedReasons: ['拦截引用了未声明实体（品牌 E）的建议'],
    };
  }

  if (scenario.moveType === 'traffic_blitz') {
    return {
      model: 'gemini-4-hydrogen',
      generatedAt: '2026-12-04',
      source: 'ai-snapshot',
      headline: `应对 ${rival} 大促增投 +${pct}%：避开大词竞价通胀，聚焦高意图收口与复购承接`,
      jdPlaybook: [
        {
          title: '1. 主动收缩红海泛词，严防 CPC 失控',
          detail: `面对 ${rival} 拉高站内大词出价，暂停「${analysis.track.jdContext.avoidGenericKeywords}」高溢价竞价，把预算转入高转化长尾词与品牌专区防守。`,
          metricAnchor: 'CPC 增幅 ≤ +10%',
        },
        {
          title: '2. 提高再营销与加购人群承接权重',
          detail: `重点收口近 15 天浏览过 ${band} 档位但未下单人群，配合限时权益券稳住核心 SKU 结算 ROAS。`,
          metricAnchor: `${band} · 压力 ROAS 达标`,
        },
      ],
      brandPlaybook: [
        {
          title: '1. 站外内容种草前置，降低站内纯竞价依赖',
          detail: `围绕「${analysis.track.jdContext.heroSpecHighlight}」加大实测口碑内容沉淀，提升自然品牌搜索占比。`,
          metricAnchor: `心智壁垒 ${analysis.self.brand.barriers.brandEquity} → 65+`,
        },
        {
          title: '2. 强化老客复购与私域会员权益',
          detail: `依托口碑护城河（当前 ${analysis.self.brand.barriers.userRetention} 分）推出以旧换新与会员专享礼遇，减少对大促竞价流量的依赖。`,
          metricAnchor: `复购壁垒 ${analysis.self.brand.barriers.userRetention}`,
        },
      ],
      guardrailNote: '预录快照遵循凹形边际递减纪律，不建议在大词 CPC 急升期硬拼曝光。',
      rejectedCount: 1,
      rejectedReasons: ['拦截引用了未声明实体（品牌 Z）的建议'],
    };
  }

  // Default: price_cut
  return {
    model: 'gemini-4-hydrogen',
    generatedAt: '2026-12-04',
    source: 'ai-snapshot',
    headline: `应对 ${rival} 主力价位降价 -${pct}%：不盲目跟降，守住 ${band} 毛利并反抢场景长尾`,
    jdPlaybook: [
      {
        title: `1. 坚守 ${band} 标价，以权益包对冲降价感知`,
        detail: `${rival} 降价 -${pct}% 将损伤其自身溢价；自身品牌保持主力成交价不滑入 ${redBand}，改用「官方延保 + 场景配件礼盒」对冲约 3%–4% 价格差，直降底线严控在 ${analysis.track.jdContext.promoFloorPct}% 内。`,
        metricAnchor: `${band} · 净毛利守恒`,
      },
      {
        title: `2. 京准通攻防词切换：保核心、抢场景、避低价`,
        detail: `提高自身品牌词与核心型号词防守出价；在 ${band} 价位重点截取「${analysis.track.jdContext.attackSceneKeywords}」场景词，否定过滤「${analysis.track.jdContext.avoidGenericKeywords}」。`,
        metricAnchor: `最近竞品距 ${analysis.nearestRival.distanceToSelf}`,
      },
      {
        title: '3. 货架主图与对比卡放大差异体验',
        detail: `首图与前两屏强化「${analysis.track.jdContext.heroSpecHighlight}」实测优势，把消费者决策锚点从“裸机便宜几百元”拉回“高频体验代差”。`,
        metricAnchor: '核心 SKU 转化稳定',
      },
    ],
    brandPlaybook: [
      {
        title: '1. 趁对手降价受损窗口，上探中高端心智',
        detail: `${analysis.track.brandContext.positioningShift}；在 ${rival} 品牌溢价因降价回落之际强化自身品质与设计溢价标签。`,
        metricAnchor: `品牌溢价 ${analysis.self.premiumScore} → 60+`,
      },
      {
        title: '2. 精简低毛利尾部 SKU，重兵聚焦空白带',
        detail: `${analysis.track.brandContext.portfolioPruneTarget}，避免在 ${redBand} 被动打消耗战。`,
        metricAnchor: `聚焦 ${band} 空白带`,
      },
      {
        title: '3. 季度壁垒投入向短板维度倾斜',
        detail: `${analysis.track.brandContext.moatPriority}；重点补齐品牌心智（${analysis.self.brand.barriers.brandEquity}）与复购口碑（${analysis.self.brand.barriers.userRetention}）。`,
        metricAnchor: `综合壁垒 ${analysis.self.barrierAverage}`,
      },
    ],
    guardrailNote: '所有建议均锚定当前模型识别的真实品牌与价格带；建议先在 1–2 个核心 SKU 上对照观察 7 天结算贡献。',
    rejectedCount: 1,
    rejectedReasons: ['拦截引用了未声明实体（品牌 E）的建议'],
  };
}

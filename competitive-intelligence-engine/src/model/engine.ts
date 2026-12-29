import type {
  ActionCard,
  BrandInput,
  EvaluatedBrand,
  ModelControls,
  PriceBandInsight,
  ShockType,
  StrategyAnalysis,
  TrackDataset,
  VerdictType,
} from '../types.ts';

const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const round1 = (value: number) => Math.round(value * 10) / 10;

export function defaultControls(track: TrackDataset): ModelControls {
  return {
    productWeight: 55,
    shockEnabled: false,
    shockType: 'price_cut',
    shockBrandId: track.defaultShockBrandId,
    shockPriceCutPct: 8,
  };
}

function baseProductScore(brand: BrandInput): number {
  const { specRatio, featureRarity, slotCoverage } = brand.dimensions;
  return round1(specRatio * 0.4 + featureRarity * 0.35 + slotCoverage * 0.25);
}

function basePremiumScore(brand: BrandInput): number {
  const { brandMindshare, highEndMix, loyaltyMoat } = brand.dimensions;
  return round1(brandMindshare * 0.45 + highEndMix * 0.3 + loyaltyMoat * 0.25);
}

function barrierAvg(brand: BrandInput): number {
  const values = Object.values(brand.barriers);
  return round1(values.reduce((sum, v) => sum + v, 0) / values.length);
}

function proximityText(distance: number, isSelf: boolean): string {
  if (isSelf) return '自身基准';
  if (distance <= 22) return '高度贴身抢客';
  if (distance <= 38) return '同场交锋区';
  return '错位安全区';
}

function applyShock(
  brand: BrandInput,
  baseX: number,
  baseY: number,
  controls: ModelControls,
  shockTargetRole: BrandInput['role'] | null,
): { x: number; y: number } {
  if (!controls.shockEnabled || controls.shockPriceCutPct <= 0) {
    return { x: baseX, y: baseY };
  }
  const pct = controls.shockPriceCutPct;
  const type = controls.shockType;

  if (brand.id === controls.shockBrandId) {
    if (type === 'new_launch') {
      // 新品抢跑：产品竞争力显著跃升，品牌声量小幅抬升
      return {
        x: round1(clamp(baseX + pct * 0.7)),
        y: round1(clamp(baseY + pct * 0.35)),
      };
    }
    if (type === 'traffic_blitz') {
      // 大促猛砸投流：短期品牌心智与曝光势能抬升，但产品本身未变
      return {
        x: baseX,
        y: round1(clamp(baseY + pct * 0.5)),
      };
    }
    // 默认突袭降价：短期性价比推高产品竞争力，但折损品牌溢价能力
    return {
      x: round1(clamp(baseX + pct * 0.55)),
      y: round1(clamp(baseY - pct * 0.85)),
    };
  }

  if (brand.role === 'self') {
    if (type === 'new_launch') {
      return {
        x: round1(clamp(baseX - pct * 0.35)),
        y: round1(clamp(baseY - pct * 0.15)),
      };
    }
    if (type === 'traffic_blitz') {
      return {
        x: baseX,
        y: round1(clamp(baseY - pct * 0.3)),
      };
    }
    const pressureFactor = shockTargetRole === 'premium' ? 0.38 : 0.28;
    return {
      x: round1(clamp(baseX - pct * pressureFactor)),
      y: round1(clamp(baseY + pct * 0.1)),
    };
  }
  return { x: baseX, y: baseY };
}

function classifyRival(
  selfItem: { x: number; y: number; barrier: number },
  rival: { x: number; y: number; barrier: number; role: BrandInput['role'] },
  distance: number,
): { verdict: VerdictType; reason: string } {
  if (rival.role === 'price_war' || (rival.y < 30 && rival.x < 45)) {
    return {
      verdict: 'avoid',
      reason: '对手靠低价走量、溢价很低，跟它卷价格只会把毛利打薄，直接避开红海。',
    };
  }
  if (rival.y - selfItem.y >= 24 && rival.barrier - selfItem.barrier >= 14) {
    return {
      verdict: 'avoid',
      reason: `对手品牌溢价高出 ${round1(rival.y - selfItem.y)} 分、综合壁垒高 ${round1(rival.barrier - selfItem.barrier)} 分，不宜硬拼品牌光环，应改用差异卖点切入空白价位。`,
    };
  }
  if (selfItem.x >= rival.x - 4 && rival.y - selfItem.y <= 22 && distance <= 36) {
    return {
      verdict: 'head_on',
      reason: `我方产品硬实力占优（${selfItem.x} vs ${rival.x}），品牌差距在可追赶区间，可直接围绕核心卖点正面抢单。`,
    };
  }
  return {
    verdict: 'differentiate',
    reason: '双方核心人群有错位空间，适合通过细分场景与稀缺配置建立差异化切入点。',
  };
}

function classifySelfOverall(
  selfX: number,
  selfY: number,
  rivals: EvaluatedBrand[],
  opportunityBand: PriceBandInsight,
): { verdict: VerdictType; reason: string } {
  const highPremiumRivals = rivals.filter(item => item.premiumScore >= selfY + 20);
  const strongProductAdvantage = rivals.filter(item => selfX >= item.productScore).length >= Math.ceil(rivals.length * 0.6);

  if (selfX >= 60 && highPremiumRivals.length > 0 && opportunityBand.tag === 'whitespace') {
    return {
      verdict: 'differentiate',
      reason: `产品硬实力排在前列（${selfX}），但品牌溢价（${selfY}）仍低于头部阵营；卡住「${opportunityBand.band}」空白带做差异化抢单是最优解。`,
    };
  }
  if (strongProductAdvantage && selfY >= 62) {
    return {
      verdict: 'head_on',
      reason: `产品力（${selfX}）与品牌溢价（${selfY}）均具优势，可围绕主力价位带发起正面份额争夺。`,
    };
  }
  if (selfX < 50 && selfY < 45) {
    return {
      verdict: 'avoid',
      reason: '产品力与品牌溢价尚未建立优势，不宜盲目铺开正面投放，先聚焦单点爆品。',
    };
  }
  return {
    verdict: 'differentiate',
    reason: `当前坐标 (${selfX}, ${selfY})，优先借差异卖点与空白价位带避开同质化价格战。`,
  };
}

function analyzePriceBands(track: TrackDataset): {
  bands: PriceBandInsight[];
  opportunity: PriceBandInsight;
  redOcean: PriceBandInsight;
} {
  const selfBrand = track.brands.find(b => b.role === 'self') ?? track.brands[0];
  const rivals = track.brands.filter(b => b.id !== selfBrand.id);

  const raw = track.priceBands.map((band, index) => {
    const selfSkus = selfBrand.priceBandSkus[index] ?? 0;
    const rivalSkus = rivals.reduce((sum, item) => sum + (item.priceBandSkus[index] ?? 0), 0);
    const totalSkus = selfSkus + rivalSkus;
    return { band, index, selfSkus, rivalSkus, totalSkus };
  });

  // 红海挤压带：非最高价位带里竞品最密集的价格带
  const redCandidate = [...raw]
    .filter(item => item.index < raw.length - 1)
    .sort((a, b) => b.rivalSkus - a.rivalSkus || b.totalSkus - a.totalSkus)[0] ?? raw[1];

  // 高潜空白带：中高价位区间（索引 2..len-2）里我方已布局优先、且竞品供给最稀薄的价位带
  const midHigh = raw.filter(item => item.index >= 2 && item.index <= raw.length - 2);
  const pool = midHigh.length ? midHigh : raw;
  const whiteCandidate = [...pool]
    .sort((a, b) => Number(b.selfSkus > 0) - Number(a.selfSkus > 0) || (a.rivalSkus - b.rivalSkus))[0] ?? raw[2];

  const bands: PriceBandInsight[] = raw.map(item => {
    if (item.index === whiteCandidate.index) {
      return { ...item, tag: 'whitespace', label: '高潜空白带' };
    }
    if (item.index === redCandidate.index) {
      return { ...item, tag: 'red_ocean', label: '红海挤压带' };
    }
    if (item.index === raw.length - 1 && item.rivalSkus >= 6) {
      return { ...item, tag: 'premium_fortress', label: '头部高溢价壁垒' };
    }
    return { ...item, tag: 'neutral', label: '常规竞争带' };
  });

  return {
    bands,
    opportunity: bands.find(b => b.tag === 'whitespace') ?? bands[2],
    redOcean: bands.find(b => b.tag === 'red_ocean') ?? bands[1],
  };
}

export function analyzeCompetition(track: TrackDataset, inputControls?: Partial<ModelControls>): StrategyAnalysis {
  const defaults = defaultControls(track);
  const shockTypeRaw = inputControls?.shockType ?? defaults.shockType;
  const shockType: ShockType = ['price_cut', 'new_launch', 'traffic_blitz'].includes(shockTypeRaw)
    ? shockTypeRaw
    : 'price_cut';

  const controls: ModelControls = {
    productWeight: clamp(Math.round(inputControls?.productWeight ?? defaults.productWeight), 20, 80),
    shockEnabled: Boolean(inputControls?.shockEnabled ?? defaults.shockEnabled),
    shockType,
    shockBrandId: inputControls?.shockBrandId ?? defaults.shockBrandId,
    shockPriceCutPct: clamp(Math.round(inputControls?.shockPriceCutPct ?? defaults.shockPriceCutPct), 0, 20),
  };
  const brandWeight = 100 - controls.productWeight;
  const shockTarget = track.brands.find(b => b.id === controls.shockBrandId) ?? null;

  const rawPoints = track.brands.map(brand => {
    const baseX = baseProductScore(brand);
    const baseY = basePremiumScore(brand);
    const { x, y } = applyShock(brand, baseX, baseY, controls, shockTarget?.role ?? null);
    const composite = round1((x * controls.productWeight + y * brandWeight) / 100);
    return { brand, baseX, baseY, x, y, composite, barrier: barrierAvg(brand) };
  });

  const selfPoint = rawPoints.find(item => item.brand.role === 'self') ?? rawPoints[0];
  const { bands, opportunity, redOcean } = analyzePriceBands(track);

  const rivalsEvaluated: EvaluatedBrand[] = rawPoints
    .filter(item => item.brand.id !== selfPoint.brand.id)
    .map(item => {
      const distance = round1(Math.hypot(selfPoint.x - item.x, selfPoint.y - item.y));
      const { verdict, reason } = classifyRival(
        { x: selfPoint.x, y: selfPoint.y, barrier: selfPoint.barrier },
        { x: item.x, y: item.y, barrier: item.barrier, role: item.brand.role },
        distance,
      );
      return {
        brand: item.brand,
        productScore: item.x,
        premiumScore: item.y,
        baseProductScore: item.baseX,
        basePremiumScore: item.baseY,
        compositeScore: item.composite,
        barrierAverage: item.barrier,
        distanceToSelf: distance,
        proximityLabel: proximityText(distance, false),
        verdict,
        verdictReason: reason,
      };
    });

  const selfVerdict = classifySelfOverall(selfPoint.x, selfPoint.y, rivalsEvaluated, opportunity);
  const selfEvaluated: EvaluatedBrand = {
    brand: selfPoint.brand,
    productScore: selfPoint.x,
    premiumScore: selfPoint.y,
    baseProductScore: selfPoint.baseX,
    basePremiumScore: selfPoint.baseY,
    compositeScore: selfPoint.composite,
    barrierAverage: selfPoint.barrier,
    distanceToSelf: 0,
    proximityLabel: '自身基准',
    verdict: selfVerdict.verdict,
    verdictReason: selfVerdict.reason,
  };

  const evaluated = [selfEvaluated, ...rivalsEvaluated];
  const nearestRival = [...rivalsEvaluated].sort((a, b) => a.distanceToSelf - b.distanceToSelf)[0] ?? rivalsEvaluated[0];
  const headOnRival = rivalsEvaluated.find(item => item.verdict === 'head_on') ?? nearestRival;
  const avoidLowRival = rivalsEvaluated.find(item => item.brand.role === 'price_war') ?? rivalsEvaluated[rivalsEvaluated.length - 1];

  const whitespaceBox = {
    xMin: 58,
    xMax: 95,
    yMin: Math.max(48, Math.min(54, Math.round(selfEvaluated.premiumScore - 16))),
    yMax: Math.min(86, Math.max(66, Math.round(selfEvaluated.premiumScore + 14))),
    label: '差异化高潜空间',
  };

  const shockSummary = controls.shockEnabled && shockTarget
    ? controls.shockType === 'new_launch'
      ? `【${shockTarget.name} 新品抢跑 +${controls.shockPriceCutPct}%】`
      : controls.shockType === 'traffic_blitz'
        ? `【${shockTarget.name} 大促增投 +${controls.shockPriceCutPct}%】`
        : `【${shockTarget.name} 降价 -${controls.shockPriceCutPct}%】`
    : '';

  const jdActions: ActionCard[] = [
    {
      title: `1. 价位带卡位（守住 ${opportunity.band} 空白带）`,
      detail: `${shockSummary}把主推预算集中在 ${opportunity.band}（竞品仅 ${opportunity.rivalSkus} 款，我方 ${opportunity.selfSkus} 款），坚决避开 ${redOcean.band} 红海价格绞杀（竞品 ${redOcean.rivalSkus} 款）。`,
      metricAnchor: `${opportunity.band} · 竞品 ${opportunity.rivalSkus} 款`,
    },
    {
      title: `2. 京准通攻防（抢 ${headOnRival.brand.name}、避 ${avoidLowRival.brand.name}）`,
      detail: controls.shockEnabled && controls.shockType === 'traffic_blitz'
        ? `对手大促猛砸大词拉高点击价，立刻暂停「${track.jdContext.avoidGenericKeywords}」高价硬拼，预算全切向「${track.jdContext.attackSceneKeywords}」高意图长尾词与再营销收口。`
        : `守住自身型号搜索词；重点截取 ${headOnRival.brand.name} 的「${track.jdContext.attackSceneKeywords}」高意图场景词，否定过滤「${track.jdContext.avoidGenericKeywords}」。`,
      metricAnchor: `贴身度 ${nearestRival.distanceToSelf} · ${nearestRival.proximityLabel}`,
    },
    {
      title: '3. 货架卖点与毛利底线',
      detail: controls.shockEnabled && shockTarget && controls.shockType === 'price_cut'
        ? `商详首屏死磕「${track.jdContext.heroSpecHighlight}」；面对 ${shockTarget.name} -${controls.shockPriceCutPct}% 降价，直降底线严控在 ${track.jdContext.promoFloorPct}% 内，改用 12 期免息 + 官方延保/权益包稳价。`
        : controls.shockEnabled && shockTarget && controls.shockType === 'new_launch'
          ? `商详首屏放大「${track.jdContext.heroSpecHighlight}」与京东现货次日达，用实机对比卡截流 ${shockTarget.name} 预售等待期订单。`
          : `商详前两屏突出「${track.jdContext.heroSpecHighlight}」，大促直降底线严控在 ${track.jdContext.promoFloorPct}% 内，避免滑入低毛利区。`,
      metricAnchor: `直降底线 ≤ ${track.jdContext.promoFloorPct}%`,
    },
  ];

  const dy = track.douyinContext ?? {
    hookAngle: `前 3 秒实拍「${track.jdContext.heroSpecHighlight}」真实场景对比，跳出枯燥参数念稿`,
    creatorProof: `联动垂类专业测评达人围绕「${track.jdContext.attackSceneKeywords}」做横评实测`,
    jdHandoff: '评论区与直播间置顶精确型号词与京东免息权益，引流回京东京准通品牌词收口成交',
  };

  const douyinActions: ActionCard[] = [
    {
      title: '1. 短视频前 3 秒痛点钩子',
      detail: controls.shockEnabled && shockTarget
        ? `${shockSummary}${dy.hookAngle}，把观望人群从比低价拉回真实使用代差。`
        : dy.hookAngle,
      metricAnchor: '完播率 · 有效进店',
    },
    {
      title: '2. 达人测评与场景截流',
      detail: dy.creatorProof,
      metricAnchor: `聚焦 ${opportunity.band}`,
    },
    {
      title: '3. 抖音种草 → 京东搜索收口',
      detail: dy.jdHandoff,
      metricAnchor: '站外种草 · 站内收口',
    },
  ];

  const xhs = track.xiaohongshuContext ?? {
    noteAngle: `以「${track.jdContext.heroSpecHighlight}」真实场景长图文测评抢占高潜种草心智，跳出纯比价逻辑`,
    kocMatrix: `围绕「${track.jdContext.attackSceneKeywords}」铺设真实买家晒单与选型避坑笔记，稳住搜词前排口碑`,
    searchBridge: `笔记与置顶评论埋入精确型号锚点，把小红书收藏种草流量高效导入京东搜索收口`,
  };

  const xiaohongshuActions: ActionCard[] = [
    {
      title: '1. 高赞图文测评与场景切口',
      detail: controls.shockEnabled && shockTarget
        ? `${shockSummary}${xhs.noteAngle}，用真实使用体验与质感细节对冲对手短期扰动。`
        : xhs.noteAngle,
      metricAnchor: '收藏率 · 搜词占位',
    },
    {
      title: '2. KOC 真实晒单与选型护城河',
      detail: xhs.kocMatrix,
      metricAnchor: `心智锚定 ${opportunity.band}`,
    },
    {
      title: '3. 小红书种草 → 京东搜词收口',
      detail: xhs.searchBridge,
      metricAnchor: '站外蓄水 · 京东成交',
    },
  ];

  const brandActions: ActionCard[] = [
    {
      title: '1. 品牌心智定位调向',
      detail: `${track.brandContext.positioningShift}，将品牌溢价指数从 ${selfEvaluated.premiumScore} 分稳步向更高梯度拉升。`,
      metricAnchor: `品牌溢价 ${selfEvaluated.premiumScore} 分`,
    },
    {
      title: '2. 产品线矩阵补位与精简',
      detail: `${track.brandContext.portfolioPruneTarget}，强化 ${opportunity.band} 核心价位梯队。`,
      metricAnchor: `自身均价 ¥${selfPoint.brand.avgPrice.toLocaleString('zh-CN')}`,
    },
    {
      title: '3. 高端护城河建设优先级',
      detail: `${track.brandContext.moatPriority}；重点补齐品牌心智（${selfPoint.brand.barriers.brandEquity}）与口碑复购（${selfPoint.brand.barriers.userRetention}）。`,
      metricAnchor: `护城河均分 ${selfEvaluated.barrierAverage}`,
    },
  ];

  const quickCounterMove = controls.shockEnabled && shockTarget
    ? controls.shockType === 'new_launch'
      ? `面对 ${shockTarget.name} 新品抢跑，京东端主推现货次日达与对比词截流，抖音与小红书同步发实机对比测评，不拼预售等待期。`
      : controls.shockType === 'traffic_blitz'
        ? `面对 ${shockTarget.name} 大促砸投流拉高 CPC，京东主动避开红海大词、死守高意图场景词，同时加码抖音与小红书站外种草导流。`
        : `若 ${shockTarget.name} 降价 -${controls.shockPriceCutPct}%，其溢价预计折损 ${round1(controls.shockPriceCutPct * 0.85)} 分；坚守 ${opportunity.band} 不盲目跟降，以权益包稳价并反抢场景词。`
    : `点击「AI 反制推演」，针对 ${shockTarget?.name ?? '头部竞品'} 模拟降价、新品抢跑或大促砸广告的 7 天攻防方案。`;

  return {
    track,
    controls,
    evaluated,
    self: selfEvaluated,
    nearestRival,
    whitespaceBox,
    priceBands: bands,
    opportunityBand: opportunity,
    redOceanBand: redOcean,
    jdActions,
    douyinActions,
    xiaohongshuActions,
    brandActions,
    quickCounterMove,
  };
}

export function parseCsvBrands(csvText: string, template: TrackDataset): TrackDataset | null {
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;
  const rows = lines.slice(1).map(line => line.split(',').map(cell => cell.trim().replace(/^"|"$/g, '')));
  const brands: BrandInput[] = [];
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const [name, shortTag, roleRaw, shareStr, priceStr, prodStr, premStr] = rows[i];
    if (!name) continue;
    const role = (['self', 'premium', 'balanced', 'value', 'price_war'].includes(roleRaw) ? roleRaw : i === 0 ? 'self' : 'balanced') as BrandInput['role'];
    const prod = clamp(Number(prodStr) || 65, 0, 100);
    const prem = clamp(Number(premStr) || 60, 0, 100);
    const ref = template.brands[i] ?? template.brands[0];
    brands.push({
      ...ref,
      id: i === 0 && role === 'self' ? 'self' : `csv-brand-${i + 1}`,
      name: name.slice(0, 32),
      shortTag: (shortTag || (role === 'self' ? '自身' : '竞品')).slice(0, 12),
      bubbleLabel: name.slice(0, 11),
      role,
      marketShare: Math.max(1, Math.min(90, Number(shareStr) || 15)),
      avgPrice: Math.max(500, Math.round(Number(priceStr) || 9999)),
      dimensions: {
        specRatio: prod,
        featureRarity: prod,
        slotCoverage: prod,
        brandMindshare: prem,
        highEndMix: prem,
        loyaltyMoat: prem,
      },
    });
  }
  if (brands.length < 2) return null;
  if (!brands.some(b => b.role === 'self')) brands[0].role = 'self';
  return {
    ...template,
    id: 'local-csv',
    name: `${template.name}（本地导入）`,
    subtitle: '本地 CSV 导入 · 仅浏览器内计算',
    brands,
    defaultShockBrandId: brands.find(b => b.role !== 'self')?.id ?? brands[0].id,
  };
}

export function validateImportedTrack(raw: unknown): TrackDataset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  if (!Array.isArray(obj.priceBands) || obj.priceBands.length < 3 || obj.priceBands.length > 7) return null;
  if (!Array.isArray(obj.brands) || obj.brands.length < 2 || obj.brands.length > 8) return null;
  const priceBands = obj.priceBands.map(item => String(item).trim()).filter(Boolean);
  if (priceBands.length !== obj.priceBands.length) return null;

  const features = Array.isArray(obj.features) && obj.features.length
    ? obj.features.slice(0, 10).map((f, idx) => ({
      id: typeof f?.id === 'string' && f.id.trim() ? f.id.trim() : `feat-${idx + 1}`,
      name: typeof f?.name === 'string' && f.name.trim() ? f.name.trim() : `卖点 ${idx + 1}`,
      tier: (f?.tier === 'baseline' ? 'baseline' : 'differentiator') as 'baseline' | 'differentiator',
    }))
    : [{ id: 'core', name: '核心差异卖点', tier: 'differentiator' as const }];

  const brands: BrandInput[] = [];
  for (let i = 0; i < obj.brands.length; i++) {
    const b = obj.brands[i] as Record<string, unknown>;
    if (!b || typeof b !== 'object' || typeof b.name !== 'string' || !b.name.trim()) return null;
    const dim = (b.dimensions ?? {}) as Record<string, unknown>;
    const bar = (b.barriers ?? {}) as Record<string, unknown>;
    const num = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 100) : fallback;
    const roleRaw = typeof b.role === 'string' ? b.role : (i === 0 ? 'self' : 'balanced');
    const role = (['self', 'premium', 'balanced', 'value', 'price_war'].includes(roleRaw) ? roleRaw : 'balanced') as BrandInput['role'];
    const skus = Array.isArray(b.priceBandSkus) && b.priceBandSkus.length === priceBands.length
      ? b.priceBandSkus.map(v => Math.max(0, Math.round(Number(v) || 0)))
      : priceBands.map(() => 1);
    const featureScores: Record<string, 'lead' | 'parity' | 'gap'> = {};
    const rawFs = (b.featureScores ?? {}) as Record<string, unknown>;
    for (const f of features) {
      const s = rawFs[f.id];
      featureScores[f.id] = s === 'lead' || s === 'gap' ? s : 'parity';
    }
    brands.push({
      id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `brand-${i + 1}`,
      name: b.name.trim().slice(0, 32),
      shortTag: typeof b.shortTag === 'string' && b.shortTag.trim() ? b.shortTag.trim().slice(0, 12) : (role === 'self' ? '自身' : '竞品'),
      bubbleLabel: typeof b.bubbleLabel === 'string' && b.bubbleLabel.trim() ? b.bubbleLabel.trim().slice(0, 14) : undefined,
      role,
      marketShare: Math.max(0.5, Math.min(95, Number(b.marketShare) || 15)),
      shareTrend: Math.max(-30, Math.min(30, Number(b.shareTrend) || 0)),
      avgPrice: Math.max(100, Math.round(Number(b.avgPrice) || 4999)),
      dimensions: {
        specRatio: num(dim.specRatio, 60),
        featureRarity: num(dim.featureRarity, 60),
        slotCoverage: num(dim.slotCoverage, 60),
        brandMindshare: num(dim.brandMindshare, 55),
        highEndMix: num(dim.highEndMix, 50),
        loyaltyMoat: num(dim.loyaltyMoat, 55),
      },
      barriers: {
        productTech: num(bar.productTech, 60),
        brandEquity: num(bar.brandEquity, 55),
        priceBreadth: num(bar.priceBreadth, 60),
        channelPower: num(bar.channelPower, 60),
        userRetention: num(bar.userRetention, 55),
      },
      priceBandSkus: skus,
      featureScores,
    });
  }

  if (!brands.some(b => b.role === 'self')) brands[0].role = 'self';
  const defaultShockBrandId = brands.find(b => b.role !== 'self')?.id ?? brands[0].id;

  return {
    id: 'local-custom',
    name: obj.name.trim().slice(0, 48),
    subtitle: '本地导入 · 浏览器内计算',
    priceBands,
    features,
    brands,
    defaultShockBrandId,
    jdContext: {
      heroSpecHighlight: '核心差异配置与高口碑卖点',
      promoFloorPct: 6,
      attackSceneKeywords: '细分高意图场景长尾词',
      avoidGenericKeywords: '低毛利泛流量大词',
    },
    brandContext: {
      positioningShift: '由同质化参数对比转向高价值细分场景心智溢价',
      portfolioPruneTarget: '缩减低毛利冗余 SKU，聚焦空白价位带核心梯队',
      moatPriority: '围绕产品差异体验与口碑复购持续加固壁垒',
    },
  };
}

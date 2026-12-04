import type {
  ActionCard,
  BrandInput,
  EvaluatedBrand,
  ModelControls,
  PriceBandInsight,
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
  if (brand.id === controls.shockBrandId) {
    // 竞品主动降价：短期性价比推高产品竞争力，但折损品牌溢价能力
    return {
      x: round1(clamp(baseX + pct * 0.55)),
      y: round1(clamp(baseY - pct * 0.85)),
    };
  }
  if (brand.role === 'self') {
    // 自身品牌受到临近价格带降价挤压，产品相对竞争力小幅承压，但坚守价位可维持品牌溢价
    const pressureFactor = shockTargetRole === 'premium' ? 0.38 : 0.28;
    return {
      x: round1(clamp(baseX - pct * pressureFactor)),
      y: round1(clamp(baseY + pct * 0.1)),
    };
  }
  return { x: baseX, y: baseY };
}

function classifyRival(selfItem: { x: number; y: number; barrier: number }, rival: { x: number; y: number; barrier: number; role: BrandInput['role'] }, distance: number): { verdict: VerdictType; reason: string } {
  // 纯低价价格战对手：壁垒低且溢价低，跟进只会破坏毛利，直接避开红海
  if (rival.role === 'price_war' || (rival.y < 30 && rival.x < 45)) {
    return {
      verdict: 'avoid',
      reason: '对手以低价走量为主、品牌溢价偏低，正面跟价会直接侵蚀毛利，建议避开低价红海。',
    };
  }
  // 头部高壁垒溢价对手：溢价与综合壁垒显著领先，避免硬碰硬
  if (rival.y - selfItem.y >= 24 && rival.barrier - selfItem.barrier >= 14) {
    return {
      verdict: 'avoid',
      reason: `对手品牌溢价领先 ${round1(rival.y - selfItem.y)} 分、综合壁垒高 ${round1(rival.barrier - selfItem.barrier)} 分，不宜正面硬碰，应切入其供给薄弱价位带。`,
    };
  }
  // 产品力我方占优或接近，且品牌溢价差距可控（或距离较近）：可正面争夺增量
  if (selfItem.x >= rival.x - 4 && rival.y - selfItem.y <= 22 && distance <= 36) {
    return {
      verdict: 'head_on',
      reason: `我方产品竞争力占优（${selfItem.x} vs ${rival.x}），溢价差距在可追赶区间内，可围绕核心卖点正面争夺转化。`,
    };
  }
  return {
    verdict: 'differentiate',
    reason: '双方定位存在错位空间，建议通过细分场景与稀缺配置建立差异化切入点。',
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
      reason: `产品竞争力位居前列（${selfX}），但品牌溢价（${selfY}）低于头部对手；借「${opportunityBand.band}」高潜空白带做差异化切入是最优解。`,
    };
  }
  if (strongProductAdvantage && selfY >= 62) {
    return {
      verdict: 'head_on',
      reason: `产品力（${selfX}）与品牌溢价（${selfY}）双线具备正面抗衡能力，可围绕主力价位带发起正面份额争夺。`,
    };
  }
  if (selfX < 50 && selfY < 45) {
    return {
      verdict: 'avoid',
      reason: '当前产品力与品牌溢价尚未建立相对优势，不宜全面铺开正面投放，需先聚焦单点爆品避开红海。',
    };
  }
  return {
    verdict: 'differentiate',
    reason: `综合坐标 (${selfX}, ${selfY})，优先借差异化卖点与空白价位带避开同质化价格战。`,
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

  // 找红海挤压带：非最高价位带里竞品 SKU 最密集的价格带
  const redCandidate = [...raw]
    .filter(item => item.index < raw.length - 1)
    .sort((a, b) => b.rivalSkus - a.rivalSkus || b.totalSkus - a.totalSkus)[0] ?? raw[1];

  // 找高潜空白带：中高端区间（索引 1..len-2）里竞品密度相对低且我方已有布局或最适合切入的价位带
  const midHigh = raw.filter(item => item.index >= 2 && item.index <= raw.length - 2);
  const whiteCandidate = [...(midHigh.length ? midHigh : raw)]
    .sort((a, b) => (a.rivalSkus - b.rivalSkus) || (b.selfSkus - a.selfSkus))[0] ?? raw[2];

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
  const controls: ModelControls = {
    productWeight: clamp(Math.round(inputControls?.productWeight ?? defaults.productWeight), 20, 80),
    shockEnabled: Boolean(inputControls?.shockEnabled ?? defaults.shockEnabled),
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
    return {
      brand,
      baseX,
      baseY,
      x,
      y,
      composite,
      barrier: barrierAvg(brand),
    };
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
    verdict: selfVerdict.verdict,
    verdictReason: selfVerdict.reason,
  };

  const evaluated = [selfEvaluated, ...rivalsEvaluated];
  const nearestRival = [...rivalsEvaluated].sort((a, b) => a.distanceToSelf - b.distanceToSelf)[0] ?? rivalsEvaluated[0];
  const headOnRival = rivalsEvaluated.find(item => item.verdict === 'head_on') ?? nearestRival;
  const avoidLowRival = rivalsEvaluated.find(item => item.brand.role === 'price_war') ?? rivalsEvaluated[rivalsEvaluated.length - 1];

  // 计算「潜在差异化空间」高亮区域（高产品力 + 中等至中高溢价且头部未完全垄断的区间）
  const whitespaceBox = {
    xMin: 56,
    xMax: 94,
    yMin: 18,
    yMax: 58,
    label: '潜在差异化空间',
  };

  const shockPrefix = controls.shockEnabled && shockTarget
    ? `【已触发 ${shockTarget.name} 降价 -${controls.shockPriceCutPct}% 冲击】`
    : '';

  const jdActions: ActionCard[] = [
    {
      title: `1. 价位带卡位（主攻 ${opportunity.band} 空白带）`,
      detail: `${shockPrefix}集中主推预算卡位 ${opportunity.band}（竞品合计仅 ${opportunity.rivalSkus} 款，我方 ${opportunity.selfSkus} 款），避开 ${redOcean.band} 红海价格绞杀（竞品 ${redOcean.rivalSkus} 款）。`,
      metricAnchor: `${opportunity.band} · 竞品 ${opportunity.rivalSkus} SKU`,
    },
    {
      title: `2. 京准通攻防（守核心、抢 ${headOnRival.brand.name} 长尾、避 ${avoidLowRival.brand.name}）`,
      detail: `守住自身核心型号词；在搜索与推荐池重点截取 ${headOnRival.brand.name} 的「${track.jdContext.attackSceneKeywords}」场景词；否定过滤「${track.jdContext.avoidGenericKeywords}」。`,
      metricAnchor: `最近竞品距 ${nearestRival.distanceToSelf}`,
    },
    {
      title: '3. 货架卖点排序与促销底线',
      detail: controls.shockEnabled && shockTarget
        ? `首图强化「${track.jdContext.heroSpecHighlight}」；面对 ${shockTarget.name} -${controls.shockPriceCutPct}% 降价，直降底线严控在 ${track.jdContext.promoFloorPct}% 以内，优先以延保/场景赠品稳住成交价。`
        : `首图与商详前两屏突出「${track.jdContext.heroSpecHighlight}」，大促直降底线控制在 ${track.jdContext.promoFloorPct}% 以内，避免滑入低毛利区。`,
      metricAnchor: `直降底线 ≤ ${track.jdContext.promoFloorPct}%`,
    },
  ];

  const brandActions: ActionCard[] = [
    {
      title: '1. 品牌心智定位调向',
      detail: `${track.brandContext.positioningShift}，将品牌溢价指数从 ${selfEvaluated.premiumScore} 分稳步抬升至 60+ 区间。`,
      metricAnchor: `品牌溢价 ${selfEvaluated.premiumScore} → 60+`,
    },
    {
      title: '2. 产品线矩阵补位与精简',
      detail: `${track.brandContext.portfolioPruneTarget}，强化 ${opportunity.band} 核心价格带梯队。`,
      metricAnchor: `自身均价 ¥${selfPoint.brand.avgPrice.toLocaleString('zh-CN')}`,
    },
    {
      title: '3. 高端竞争壁垒建设优先级',
      detail: `${track.brandContext.moatPriority}；当前最大壁垒差在品牌心智（${selfPoint.brand.barriers.brandEquity}）与口碑复购（${selfPoint.brand.barriers.userRetention}）。`,
      metricAnchor: `壁垒均分 ${selfEvaluated.barrierAverage}`,
    },
  ];

  const quickCounterMove = controls.shockEnabled && shockTarget
    ? `若 ${shockTarget.name} 主力价位降价 -${controls.shockPriceCutPct}%，其品牌溢价预计下滑 ${(shockTarget ? round1(controls.shockPriceCutPct * 0.85) : 0)} 分；建议坚守 ${opportunity.band} 主力成交价不盲目跟降，京东端改以「延保 + 场景权益包」保毛利并反抢其核心场景词。`
    : `点击打开「AI 反制推演」，模拟 ${shockTarget?.name ?? '头部竞品'} 降价或发新品时的京东 7 天应对与品牌季度调向方案。`;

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
    brandActions,
    quickCounterMove,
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

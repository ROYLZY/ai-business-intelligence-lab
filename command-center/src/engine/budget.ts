import type {
  LineSimResult,
  PlanConfig,
  PlanEvalRow,
  PlanId,
  PoolConfig,
  PoolId,
  PoolSimResult,
  PressureConfig,
  ProductLineConfig,
} from '../types.ts';

export const POOL_LABELS: Record<PoolId, string> = {
  intent_search: '京东精准搜索',
  discovery: '抖音内容拓新',
  xiaohongshu: '小红书内容种草',
  retargeting: '站内再营销追投',
};

export const PLAN_LABELS: Record<PlanId, string> = {
  coverage: '覆盖优先',
  balanced: '均衡增长',
  intent: '高意图优先',
};

export const DEFAULT_PLANS: PlanConfig[] = [
  { id: 'coverage', weights: [20, 38, 27, 15] },
  { id: 'balanced', weights: [40, 22, 20, 18] },
  { id: 'intent', weights: [60, 10, 12, 18] },
];

export interface BudgetModelInput {
  budget: number;
  referenceBudget: number;
  days: number;
  roasFloor: number;
  utilizationFloor: number;
  cpcInflation: number;
  demandCvrBoostPct: number;
  pressure: PressureConfig;
  lines: ProductLineConfig[];
  pools: PoolConfig[];
  plans: PlanConfig[];
}

const TOL = 1e-6;

function divide(a: number, b: number): number | null {
  return b > 0 ? a / b : null;
}

function simulatePool(
  pool: PoolConfig,
  planned: number,
  pressure: PressureConfig,
  cpcInflation: number,
  cvrBoostFactor: number,
) {
  const baseCpc = pool.cpc * (1 + pressure.cpcUp / 100);
  const capScale = Math.max(0.1, 1 - pressure.capacityDown / 100);
  const capacity = pool.capacity * capScale;
  const firstCapacity = pool.firstCapacity * capScale;
  const cvrScale = Math.max(0.05, (1 - pressure.cvrDown / 100) * cvrBoostFactor) / 100;

  const refBudget = baseCpc * capacity;
  const utilRatio = refBudget > 0 ? Math.min(planned / refBudget, 1) : 0;
  const cpc = baseCpc * (1 + (cpcInflation / 100) * utilRatio);
  const clicks = capacity > 0 ? Math.min(planned / cpc, capacity) : 0;
  const spend = Math.min(planned, clicks * cpc);
  const scale = 2 * firstCapacity;
  const smoothOrders = scale > 0
    ? pool.nextCvr * clicks + (pool.firstCvr - pool.nextCvr) * scale * (1 - Math.exp(-clicks / scale))
    : pool.nextCvr * clicks;
  const orders = smoothOrders * cvrScale;
  const gmv = orders * pool.aov;

  return {
    id: pool.id,
    planned,
    spend,
    unused: Math.max(0, planned - spend),
    clicks,
    capacity,
    orders,
    gmv,
    roas: divide(gmv, spend),
    capped: planned > 0 && clicks + TOL >= capacity,
    fillPct: capacity > 0 ? Math.min(100, Math.round((clicks / capacity) * 100)) : 0,
  };
}

export function simulateScenario(input: BudgetModelInput, plan: PlanConfig, scenario: 'base' | 'stress') {
  const pressure: PressureConfig = scenario === 'stress'
    ? input.pressure
    : { cpcUp: 0, cvrDown: 0, capacityDown: 0 };
  const cvrBoost = Math.max(0.75, 1 + input.demandCvrBoostPct / 100);

  const lineOutputs = input.lines.map(line => {
    const lineBudget = (input.budget * line.budgetShare) / 100;
    const pools = input.pools.map((pool, idx) => simulatePool(
      {
        ...pool,
        cpc: (pool.cpc * line.cpcFactor) / 100,
        firstCvr: Math.min(100, (pool.firstCvr * line.cvrFactor) / 100),
        nextCvr: Math.min(100, (pool.nextCvr * line.cvrFactor) / 100),
        capacity: (pool.capacity * line.capacityShare) / 100,
        firstCapacity: (pool.firstCapacity * line.capacityShare) / 100,
        aov: (pool.aov * line.aovFactor) / 100,
      },
      (lineBudget * plan.weights[idx]) / 100,
      pressure,
      input.cpcInflation,
      cvrBoost,
    ));
    const spend = pools.reduce((s, p) => s + p.spend, 0);
    const orders = pools.reduce((s, p) => s + p.orders, 0);
    const gmv = pools.reduce((s, p) => s + p.gmv, 0);
    return { id: line.id, name: line.name, budget: lineBudget, spend, orders, gmv, roas: divide(gmv, spend), pools };
  });

  const pools: PoolSimResult[] = input.pools.map((pool, idx) => {
    const planned = (input.budget * plan.weights[idx]) / 100;
    const details = lineOutputs.map(l => l.pools[idx]);
    const spend = details.reduce((s, p) => s + p.spend, 0);
    const clicks = details.reduce((s, p) => s + p.clicks, 0);
    const capacity = details.reduce((s, p) => s + p.capacity, 0);
    const orders = details.reduce((s, p) => s + p.orders, 0);
    const gmv = details.reduce((s, p) => s + p.gmv, 0);
    return {
      id: pool.id,
      planned,
      spend,
      unused: Math.max(0, planned - spend),
      clicks,
      capacity,
      orders,
      gmv,
      roas: divide(gmv, spend),
      capped: planned > 0 && clicks + TOL >= capacity,
      fillPct: capacity > 0 ? Math.min(100, Math.round((clicks / capacity) * 100)) : 0,
    };
  });

  const spend = pools.reduce((s, p) => s + p.spend, 0);
  const clicks = pools.reduce((s, p) => s + p.clicks, 0);
  const orders = pools.reduce((s, p) => s + p.orders, 0);
  const gmv = pools.reduce((s, p) => s + p.gmv, 0);

  return {
    spend,
    unused: Math.max(0, input.budget - spend),
    clicks,
    orders,
    gmv,
    roas: divide(gmv, spend),
    utilization: divide(spend, input.budget),
    pools,
    lineOutputs,
  };
}

export function marginalStepOf(referenceBudget: number): number {
  return referenceBudget >= 100_000 ? 10_000 : 1_000;
}

export function exactMarginalRoas(input: BudgetModelInput, plan: PlanConfig, scenario: 'base' | 'stress'): number | null {
  const delta = marginalStepOf(input.referenceBudget);
  const cur = simulateScenario(input, plan, scenario);
  const nxt = simulateScenario({ ...input, budget: input.budget + delta }, plan, scenario);
  return delta > 0 ? (nxt.gmv - cur.gmv) / delta : null;
}

export function evaluateBudgetPlans(input: BudgetModelInput): { rows: PlanEvalRow[]; bestPlanId: PlanId | null } {
  const rows: PlanEvalRow[] = input.plans.map(plan => {
    const base = simulateScenario(input, plan, 'base');
    const stress = simulateScenario(input, plan, 'stress');
    const failures: string[] = [];
    if (stress.roas === null || stress.roas + TOL < input.roasFloor) failures.push('大促 ROAS 低于底线');
    if (stress.utilization === null || stress.utilization * 100 + TOL < input.utilizationFloor) {
      failures.push('大促预算利用率不足');
    }
    const lines: LineSimResult[] = base.lineOutputs.map((line, idx) => ({
      id: line.id,
      name: line.name,
      budget: line.budget,
      spend: line.spend,
      gmv: line.gmv,
      roas: line.roas,
      stressGmv: stress.lineOutputs[idx].gmv,
      stressRoas: stress.lineOutputs[idx].roas,
      orders: line.orders,
    }));
    return {
      id: plan.id,
      base: {
        spend: base.spend,
        unused: base.unused,
        clicks: base.clicks,
        orders: base.orders,
        gmv: base.gmv,
        roas: base.roas,
        utilization: base.utilization,
        pools: base.pools,
      },
      stress: {
        spend: stress.spend,
        unused: stress.unused,
        clicks: stress.clicks,
        orders: stress.orders,
        gmv: stress.gmv,
        roas: stress.roas,
        utilization: stress.utilization,
        pools: stress.pools,
      },
      lines,
      failures,
    };
  });

  const eligible = rows.filter(r => r.failures.length === 0)
    .sort((a, b) => b.base.gmv - a.base.gmv || (b.stress.utilization ?? 0) - (a.stress.utilization ?? 0));
  return { rows, bestPlanId: eligible[0]?.id ?? null };
}

export function locateOptimalCap(input: BudgetModelInput, planId: PlanId): number | null {
  const plan = input.plans.find(p => p.id === planId);
  if (!plan) return null;
  const ceiling = Math.max(input.referenceBudget * 2, input.budget * 1.5);
  const step = marginalStepOf(input.referenceBudget);
  const floor = Math.max(input.roasFloor, 0.5);
  let bestBudget: number | null = null;
  const count = Math.floor(ceiling / step);

  for (let i = 1; i <= count; i++) {
    const b = i * step;
    const cand: BudgetModelInput = { ...input, budget: b };
    const stress = simulateScenario(cand, plan, 'stress');
    const roasOk = stress.roas !== null && stress.roas + TOL >= input.roasFloor;
    const utilOk = stress.utilization !== null && stress.utilization * 100 + TOL >= input.utilizationFloor;
    const m = exactMarginalRoas(cand, plan, 'base');
    if (roasOk && utilOk && m !== null && m + TOL >= floor) {
      bestBudget = b;
    }
  }
  return bestBudget;
}

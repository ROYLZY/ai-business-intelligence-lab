import { DEMO as PROART_KEYWORD_DEMO } from '../../../keyword-semantic-engine/src/demo.ts';
import type { Evidence, Sku } from '../../../keyword-semantic-engine/src/types.ts';
import type {
  CampaignBrief,
  IndustrySignal,
  PoolConfig,
  PresetId,
  PressureConfig,
  PressureStage,
  ProductLineConfig,
} from '../types.ts';

export const PRESSURE_STAGES: Record<PressureStage, { label: string; tag: string; budgetRatio: number; days: number; pressure: PressureConfig; roasDelta: number }> = {
  warmup: { label: '新品蓄水期', tag: '温和竞价', budgetRatio: 0.6, days: 14, pressure: { cpcUp: 15, cvrDown: 10, capacityDown: 10 }, roasDelta: 0.5 },
  launch: { label: '首发冲量期', tag: '默认标杆', budgetRatio: 1.0, days: 30, pressure: { cpcUp: 25, cvrDown: 20, capacityDown: 20 }, roasDelta: 0 },
  promo618: { label: '618 大促抗压', tag: '极端竞价', budgetRatio: 1.5, days: 30, pressure: { cpcUp: 35, cvrDown: 25, capacityDown: 25 }, roasDelta: -0.5 },
};

export interface PresetBundle {
  id: PresetId;
  shortTitle: string;
  badge: string;
  trackName: string;
  competitionTrackId: string;
  defaultBrief: CampaignBrief;
  referenceBudget: number;
  cpcInflation: number;
  lines: ProductLineConfig[];
  pools: PoolConfig[];
  signals: IndustrySignal[];
  skus: Sku[];
  commerceKeywords: Evidence[];
  adsKeywords: Evidence[];
}

function makeEvidence(source: 'commerce' | 'ads', rows: { keyword: string; signal: string; clicks?: number; orders?: number }[], file: string): Evidence[] {
  return rows.map((item, idx) => ({
    source,
    keyword: item.keyword,
    category: '3C 数码',
    period: '近30天',
    scope: '全域搜索',
    signal: item.signal,
    clicks: item.clicks ?? null,
    orders: item.orders ?? null,
    orderLabel: item.orders !== undefined ? '参考转化' : '',
    file,
    sheet: source === 'commerce' ? '商智热搜' : '京准通词表',
    row: idx + 2,
  }));
}

const TX7_SKUS: Sku[] = [
  {
    id: '100871001',
    title: '华硕天选7 Pro 16英寸 满功耗独显 2.5K高刷 魔幻青 32GB 1TB 游戏本',
    category: '游戏本',
    brand: '华硕',
    price: 9499,
    features: ['32GB', '1TB', '2.5K', '高刷', '白色', '魔幻青', '轻薄游戏本', '满功耗独显', '100W PD快充'],
    scenes: ['游戏', '3A大作', '大学生', '工科建模', '视频剪辑', '宿舍开黑', '校园携带'],
    aliases: ['天选7 Pro', '天选7', 'TX7 Pro', '天选游戏本'],
  },
  {
    id: '100871002',
    title: '华硕天选7 Pro 高配进阶版 16英寸 2.5K 240Hz 日蚀灰 64GB 2TB 游戏本',
    category: '游戏本',
    brand: '华硕',
    price: 11999,
    features: ['64GB', '2TB', '2.5K', '240Hz', '满功耗独显', '轻薄游戏本', '日蚀灰'],
    scenes: ['3A大作', '3D渲染', '影视后期', '重度游戏', '深度学习'],
    aliases: ['天选7 Pro', '天选7高配', 'TX7 Pro'],
  },
];

const TX7_COMMERCE = makeEvidence('commerce', [
  { keyword: '华硕天选7 Pro 32GB 1TB 魔幻青 大学生游戏本', signal: 'Top 3' },
  { keyword: '白色轻薄高颜值游戏本 适合带去图书馆和宿舍开黑', signal: 'Top 6' },
  { keyword: '天选7 Pro 对比拯救者 哪款更轻更适合大学生', signal: 'Top 8' },
  { keyword: '9000左右 2.5K高刷 满功耗独显 大学生工科建模游戏本', signal: 'Top 11' },
  { keyword: '华硕天选7 Pro 64GB 2TB 3D渲染影视后期游戏本', signal: 'Top 15' },
  { keyword: '240Hz 高刷大内存 2TB 3A大作重度游戏本推荐', signal: 'Top 18' },
  { keyword: '预算5000以内 便宜入门游戏本推荐', signal: 'Top 22' },
  { keyword: '游戏本', signal: 'Top 1' },
  { keyword: '华硕天选7 Pro 100W PD快充 校园便携游戏本', signal: 'Top 25' },
  { keyword: '机械革命极光Pro 7000元游戏本怎么样', signal: 'Top 27' },
], '天选7Pro_商智热搜脱敏.csv');

const TX7_ADS = makeEvidence('ads', [
  { keyword: '华硕天选7 Pro 32GB 1TB 魔幻青 大学生游戏本', signal: '高转化', clicks: 680, orders: 42 },
  { keyword: '天选7 Pro 日蚀灰 64GB 2TB 240Hz 高配游戏本', signal: '高客单', clicks: 310, orders: 19 },
  { keyword: '白色轻薄高颜值游戏本 适合带去图书馆和宿舍开黑', signal: '场景词', clicks: 520, orders: 28 },
  { keyword: '华硕天选7 Pro 100W PD快充 校园便携游戏本', signal: '场景词', clicks: 290, orders: 16 },
  { keyword: '9000左右 2.5K高刷 满功耗独显 大学生工科建模游戏本', signal: '价格带', clicks: 410, orders: 23 },
  { keyword: '天选7 Pro 32GB 游戏本 视频剪辑 3A大作', signal: '核心词', clicks: 470, orders: 29 },
  { keyword: '华硕天选7 Pro 64GB 2TB 3D渲染影视后期游戏本', signal: '高客单', clicks: 245, orders: 15 },
  { keyword: '二手翻新游戏本 4000元', signal: '否定排查', clicks: 85, orders: 0 },
], '天选7Pro_京准通词表脱敏.csv');

const AZOTH_SKUS: Sku[] = [
  {
    id: '100992001',
    title: 'ROG 夜魔 旗舰客制化三模无线机械键盘 OLED小屏 Gasket 雪武白轴',
    category: '机械键盘',
    brand: 'ROG',
    price: 1499,
    features: ['客制化', '三模无线', 'OLED小屏', 'Gasket', '雪武白轴', '热插拔', '金属上盖', '低延迟'],
    scenes: ['电竞游戏', '桌搭美学', '送男友礼物', '客制化改轴', '码字办公'],
    aliases: ['ROG夜魔', '夜魔键盘', '魔导士', 'Azoth'],
  },
  {
    id: '100992002',
    title: 'ROG 魔导士 Ace HFX 磁轴紧凑电竞机械键盘 65配列 极速触发',
    category: '机械键盘',
    brand: 'ROG',
    price: 999,
    features: ['磁轴', '65配列', '极速触发', '紧凑便携', '电竞键盘', 'RT快速触发'],
    scenes: ['瓦罗兰特', 'CS2', 'FPS电竞', '小桌面桌搭'],
    aliases: ['魔导士', 'ROG魔导士', '魔导士磁轴', 'Falchion'],
  },
];

const AZOTH_COMMERCE = makeEvidence('commerce', [
  { keyword: 'ROG夜魔 雪武白轴 客制化三模无线机械键盘 OLED小屏', signal: 'Top 2' },
  { keyword: '1500元左右 高端客制化机械键盘 送男友礼物桌搭天花板', signal: 'Top 5' },
  { keyword: 'ROG魔导士 磁轴 65配列 瓦罗兰特CS2 FPS电竞键盘', signal: 'Top 7' },
  { keyword: 'Gasket 消音 金属上盖 热插拔无线机械键盘 麻将音', signal: 'Top 10' },
  { keyword: '999元 紧凑小桌面 磁轴RT快速触发 FPS游戏键盘', signal: 'Top 14' },
  { keyword: '百元平替 199元入门机械键盘 学生宿舍', signal: 'Top 19' },
  { keyword: '机械键盘', signal: 'Top 1' },
  { keyword: 'Wooting 60HE 和 ROG 魔导士磁轴哪个打瓦罗兰特好', signal: 'Top 12' },
  { keyword: 'ROG夜魔 Gasket 客制化改轴 无线低延迟电竞键盘', signal: 'Top 9' },
], 'ROG外设_商智热搜脱敏.csv');

const AZOTH_ADS = makeEvidence('ads', [
  { keyword: 'ROG夜魔 雪武白轴 客制化三模无线机械键盘 OLED小屏', signal: '高转化', clicks: 820, orders: 64 },
  { keyword: '1500元左右 高端客制化机械键盘 送男友礼物桌搭天花板', signal: '礼赠词', clicks: 540, orders: 39 },
  { keyword: 'ROG魔导士 磁轴 65配列 瓦罗兰特CS2 FPS电竞键盘', signal: '高转化', clicks: 690, orders: 52 },
  { keyword: 'ROG夜魔 Gasket 客制化改轴 无线低延迟电竞键盘', signal: '核心词', clicks: 480, orders: 34 },
  { keyword: '999元 紧凑小桌面 磁轴RT快速触发 FPS游戏键盘', signal: '场景词', clicks: 410, orders: 29 },
  { keyword: 'Gasket 消音 金属上盖 热插拔无线机械键盘 麻将音', signal: '小红书回搜', clicks: 390, orders: 24 },
  { keyword: '99元网吧有线机械键盘', signal: '否定排查', clicks: 120, orders: 0 },
], 'ROG外设_京准通词表脱敏.csv');

export const PRESET_BUNDLES: Record<PresetId, PresetBundle> = {
  'proart16-spark': {
    id: 'proart16-spark',
    shortTitle: '创16 RTX Spark · 248万',
    badge: '超旗舰 AI 创作本',
    trackName: '创16 · AI 专业创作本（¥28,999–39,999）',
    competitionTrackId: 'proart16-spark',
    referenceBudget: 2_480_000,
    cpcInflation: 25,
    defaultBrief: {
      presetId: 'proart16-spark',
      campaignName: '创16 RTX Spark 全域新品首发战役',
      budget: 2_480_000,
      days: 30,
      roasFloor: 6.0,
      utilizationFloor: 70,
      pressureStage: 'launch',
      strategyOverride: 'auto',
      shockEnabled: false,
      shockType: 'price_cut',
      shockIntensityPct: 8,
      adoptAiLexicon: true,
      alignment: { principle: 'roas_first', focus: 'flagship_hero', reviewWindowDays: 7, maxUnusedPct: 10 },
      customIntelNote: '',
      customSkus: null,
      customKeywords: null,
      customSkuFileName: '',
      customKeywordFileName: '',
    },
    lines: [
      { id: 'proart-spark', name: '创16 RTX Spark', budgetShare: 40, capacityShare: 26, cpcFactor: 140, cvrFactor: 40, aovFactor: 279 },
      { id: 'proart-main', name: 'ProArt / 旗舰全能主力', budgetShare: 35, capacityShare: 36, cpcFactor: 105, cvrFactor: 88, aovFactor: 118 },
      { id: 'cashcow-core', name: '轻薄 / 游戏走量主力', budgetShare: 25, capacityShare: 38, cpcFactor: 82, cvrFactor: 158, aovFactor: 60 },
    ],
    pools: [
      { id: 'intent_search', cpc: 6.6, firstCvr: 1.06, nextCvr: 0.24, firstCapacity: 42_000, capacity: 148_000, aov: 12_000 },
      { id: 'discovery', cpc: 3.1, firstCvr: 0.30, nextCvr: 0.08, firstCapacity: 115_000, capacity: 470_000, aov: 12_000 },
      { id: 'xiaohongshu', cpc: 4.3, firstCvr: 0.62, nextCvr: 0.16, firstCapacity: 74_000, capacity: 255_000, aov: 12_000 },
      { id: 'retargeting', cpc: 5.6, firstCvr: 1.24, nextCvr: 0.34, firstCapacity: 32_000, capacity: 105_000, aov: 12_000 },
    ],
    signals: [
      {
        id: 'sig-ai-local',
        title: '企业隐私知识库与本地大模型部署成专业创作者高意图刚需',
        source: 'NVIDIA 官方技术博客 / 36氪 / 少数派',
        date: '2026-12',
        summary: '128GB 统一内存可在离线断网环境下流畅运行 32B–70B 参数模型与 ComfyUI 批量出图，明显拉开与常规 16G 显存笔电的体验代差。',
        score: 88,
        supports: 4,
        reliability: 86,
        hotKeywords: ['本地大模型', '128GB 统一内存', 'ComfyUI', '离线合同知识库'],
        counterSignal: '三万级客单决策周期长，需搭配小红书与抖音真实实测缩短决策链路。',
      },
      {
        id: 'sig-oled-workflow',
        title: 'AIGC 影视后期与建筑设计工作室加速从纯云端转向“端云混合”工作站',
        source: 'IT之家 / 行业调研纪要',
        date: '2026-12',
        summary: '高色准 4K OLED 触屏 + Windows RTX 原生软件生态成为承接 Mac 外溢设计需求的核心抓手。',
        score: 82,
        supports: 3,
        reliability: 81,
        hotKeywords: ['4K OLED', 'AI 创作本', 'Windows RTX'],
      },
    ],
    skus: PROART_KEYWORD_DEMO.sku,
    commerceKeywords: PROART_KEYWORD_DEMO.commerce,
    adsKeywords: PROART_KEYWORD_DEMO.ads,
  },
  'tx7-pro': {
    id: 'tx7-pro',
    shortTitle: '天选7 Pro · 467万',
    badge: '高刷爆款游戏本',
    trackName: '天选7 Pro · 高颜值满血游戏本（¥8,499–11,999）',
    competitionTrackId: 'tx7-pro',
    referenceBudget: 4_670_000,
    cpcInflation: 28,
    defaultBrief: {
      presetId: 'tx7-pro',
      campaignName: '华硕天选7 Pro 全域冲量战役',
      budget: 4_670_000,
      days: 30,
      roasFloor: 6.5,
      utilizationFloor: 70,
      pressureStage: 'launch',
      strategyOverride: 'auto',
      shockEnabled: false,
      shockType: 'traffic_blitz',
      shockIntensityPct: 10,
      adoptAiLexicon: true,
      alignment: { principle: 'roas_first', focus: 'balanced_scale', reviewWindowDays: 7, maxUnusedPct: 10 },
      customIntelNote: '',
      customSkus: null,
      customKeywords: null,
      customSkuFileName: '',
      customKeywordFileName: '',
    },
    lines: [
      { id: 'tx7-main', name: '天选7 Pro 主力爆款', budgetShare: 50, capacityShare: 46, cpcFactor: 100, cvrFactor: 105, aovFactor: 100 },
      { id: 'tx7-high', name: '天选7 Pro 高配进阶版', budgetShare: 30, capacityShare: 28, cpcFactor: 118, cvrFactor: 78, aovFactor: 126 },
      { id: 'tx7-entry', name: '游戏本引流走量款', budgetShare: 20, capacityShare: 26, cpcFactor: 86, cvrFactor: 135, aovFactor: 79 },
    ],
    pools: [
      { id: 'intent_search', cpc: 5.9, firstCvr: 1.24, nextCvr: 0.28, firstCapacity: 94_000, capacity: 318_000, aov: 9_500 },
      { id: 'discovery', cpc: 2.75, firstCvr: 0.40, nextCvr: 0.10, firstCapacity: 255_000, capacity: 1_020_000, aov: 9_500 },
      { id: 'xiaohongshu', cpc: 3.9, firstCvr: 0.60, nextCvr: 0.16, firstCapacity: 130_000, capacity: 450_000, aov: 9_500 },
      { id: 'retargeting', cpc: 4.9, firstCvr: 1.48, nextCvr: 0.40, firstCapacity: 68_000, capacity: 225_000, aov: 9_500 },
    ],
    signals: [
      {
        id: 'sig-tx-campus',
        title: '高校与年轻客群选购游戏本明显向“2.2kg 轻量化 + 高颜值配色”迁移',
        source: '京东 3C 消费趋势 / 小红书数码热榜',
        date: '2026-12',
        summary: '传统 3kg 傻大黑粗游戏本在校园通勤与女生玩家中弃购率走高，魔幻青/纯白轻薄满功耗游戏本搜索增速领先大盘。',
        score: 85,
        supports: 3,
        reliability: 82,
        hotKeywords: ['白色轻薄游戏本', '大学生高颜值', '天选7 Pro'],
        counterSignal: '6000–7999 元档价格战白热化，需死守 8000–9999 元利润核心带。',
      },
      {
        id: 'sig-tx-gpu',
        title: '3A 大作与工科建模叠加，32GB + 1TB 成为 9000 元档刚性起跳配置',
        source: 'IT之家 / 渠道周报',
        date: '2026-12',
        summary: '大内存和 100W PD 便携快充成为影响下单临门一脚的关键差异卖点。',
        score: 79,
        supports: 3,
        reliability: 78,
        hotKeywords: ['32GB 1TB', '工科建模', 'PD 快充'],
      },
    ],
    skus: TX7_SKUS,
    commerceKeywords: TX7_COMMERCE,
    adsKeywords: TX7_ADS,
  },
  'rog-azoth': {
    id: 'rog-azoth',
    shortTitle: 'ROG 夜魔/魔导士 · 98万',
    badge: '高种草客制化外设',
    trackName: 'ROG 夜魔 / 魔导士 · 旗舰电竞客制化键盘（¥999–1,899）',
    competitionTrackId: 'rog-azoth',
    referenceBudget: 980_000,
    cpcInflation: 24,
    defaultBrief: {
      presetId: 'rog-azoth',
      campaignName: 'ROG 夜魔/魔导士 小红书桌搭破圈战役',
      budget: 980_000,
      days: 30,
      roasFloor: 4.0,
      utilizationFloor: 70,
      pressureStage: 'launch',
      strategyOverride: 'auto',
      shockEnabled: false,
      shockType: 'price_cut',
      shockIntensityPct: 8,
      adoptAiLexicon: true,
      alignment: { principle: 'roas_first', focus: 'flagship_hero', reviewWindowDays: 7, maxUnusedPct: 10 },
      customIntelNote: '',
      customSkus: null,
      customKeywords: null,
      customSkuFileName: '',
      customKeywordFileName: '',
    },
    lines: [
      { id: 'azoth-flagship', name: 'ROG 夜魔旗舰无线版', budgetShare: 45, capacityShare: 38, cpcFactor: 118, cvrFactor: 76, aovFactor: 150 },
      { id: 'azoth-main', name: 'ROG 魔导士主力热销款', budgetShare: 35, capacityShare: 38, cpcFactor: 96, cvrFactor: 112, aovFactor: 100 },
      { id: 'desk-bundle', name: '键鼠桌搭连带款', budgetShare: 20, capacityShare: 24, cpcFactor: 80, cvrFactor: 148, aovFactor: 62 },
    ],
    pools: [
      { id: 'intent_search', cpc: 2.2, firstCvr: 3.0, nextCvr: 0.65, firstCapacity: 46_000, capacity: 148_000, aov: 800 },
      { id: 'discovery', cpc: 1.15, firstCvr: 1.05, nextCvr: 0.25, firstCapacity: 140_000, capacity: 540_000, aov: 800 },
      { id: 'xiaohongshu', cpc: 1.45, firstCvr: 2.15, nextCvr: 0.52, firstCapacity: 98_000, capacity: 340_000, aov: 800 },
      { id: 'retargeting', cpc: 1.9, firstCvr: 3.7, nextCvr: 0.95, firstCapacity: 35_000, capacity: 120_000, aov: 800 },
    ],
    signals: [
      {
        id: 'sig-desk-xhs',
        title: '小红书“高颜值桌搭 + 节礼送男友”推动千元级客制化机械键盘爆发',
        source: '小红书外设品类月报 / 抖音开箱趋势',
        date: '2026-12',
        summary: 'Gasket 消音麻将音、金属质感与可玩 OLED 小屏把键盘从工具升级为桌面社交单品，显著脱离 300 元档内卷。',
        score: 86,
        supports: 4,
        reliability: 84,
        hotKeywords: ['桌搭天花板', '送男友礼物', '雪武白轴', 'OLED 小屏'],
        counterSignal: '300–699 元卷王品牌频繁低价洗牌，切忌下探低价带。',
      },
      {
        id: 'sig-fps-mag',
        title: '《瓦罗兰特》《CS2》赛事带火 65 配列磁轴 RT 快速触发刚需',
        source: '电竞硬件社区 / 电商热搜榜',
        date: '2026-12',
        summary: '硬核 FPS 玩家对极速触发与紧凑不挡鼠标空间高度敏感，形成双轮驱动。',
        score: 81,
        supports: 3,
        reliability: 79,
        hotKeywords: ['磁轴', '瓦罗兰特', '65配列'],
      },
    ],
    skus: AZOTH_SKUS,
    commerceKeywords: AZOTH_COMMERCE,
    adsKeywords: AZOTH_ADS,
  },
};

export const SKU_CSV_TEMPLATE = [
  'SKU ID,商品名称,品类,品牌,价格,卖点(分号分隔),适用场景(分号分隔)',
  '100323052965,华硕ProArt 创16 RTX Spark 128GB 1TB AI创作本,AI创作本,华硕,37999,128GB统一内存;4K OLED触屏;离线大模型,本地大模型;ComfyUI生图;4K剪辑',
  '100422325824,华硕ProArt 创16 RTX Spark 64GB 1TB AI创作本,AI创作本,华硕,28999,64GB统一内存;4K OLED触屏;Windows RTX,AI开发;设计修图;移动办公',
].join('\n');

export const KEYWORD_CSV_TEMPLATE = [
  '来源(商智/京准通),搜索词,热度或标签,点击数,参考订单',
  '商智,本地跑 Qwen 32B 选 64GB 还是 128GB 的笔记本,Top 4,,',
  '京准通,华硕创16 RTX Spark 128GB 统一内存 本地大模型,高转化,420,18',
  '京准通,在本地用 ComfyUI 批量做商品图 需要多少内存的笔记本,场景词,310,12',
].join('\n');

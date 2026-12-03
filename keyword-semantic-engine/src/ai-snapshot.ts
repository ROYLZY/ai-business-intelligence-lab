import { DEMO } from './demo.ts';
import type { Evidence, Inputs, LexiconEntry, LexiconPatch, Status } from './types.ts';

const period = 'AI 语义评测周期';
const makeEvidence = (
  source: 'commerce' | 'ads',
  keyword: string,
  category: string,
  i: number,
  clicks: number | null = null,
  orders: number | null = null,
): Evidence => ({
  source,
  keyword,
  category,
  row: i + 2,
  file: source === 'commerce' ? '商智口语样本.csv' : '京准通口语样本.csv',
  sheet: '口语长尾',
  period,
  scope: source === 'ads' ? '口语长尾单元' : '',
  signal: source === 'commerce' ? String(i + 1) : '',
  clicks,
  orders,
  orderLabel: orders === null ? '' : '成交订单数',
});

const colloquialCommerce: [string, string][] = [
  ['经常飞 7000元以内 32GB内存超级本推荐', ''],
  ['不插电用一天 北辰超级本怎么选', ''],
  ['背着通勤不累 6500元以内 32GB超级本', ''],
  ['剪视频 9000元以内 32GB内存满血独显全能本推荐', ''],
  ['打3A大作 9000元以下 32GB满血显卡创作本', ''],
  ['猫主子掉毛 3500元以内 防卡毛扫拖神器推荐', ''],
  ['出租屋 晚上不吵 3000元以内自动擦地机怎么买', ''],
  ['PS5搭子 5000元以内 65寸高刷4K彩电推荐', ''],
  ['客厅看大片 65寸高对比度MiniLED彩电', ''],
  ['5000元以内 不插电用一天 32GB超级本', ''],
  ['经常飞 北辰超级本 维修点', ''],
  ['2000元以内 猫主子防卡毛扫拖神器', ''],
  ['全能本推荐', ''],
  ['出差办公 7000元以内 32GB内存轻薄笔记本推荐', '笔记本'],
  ['宠物家庭 3500元以内 防缠绕扫拖机器人推荐', '扫地机器人'],
  ['主机游戏 HDMI2.1 120Hz电视推荐', '电视'],
];

const colloquialAds: [string, string, number, number][] = [
  ['经常飞 7000元以内 32GB内存超级本推荐', '', 92, 7],
  ['剪视频 9000元以内 32GB内存满血独显全能本推荐', '', 78, 5],
  ['猫主子掉毛 3500元以内 防卡毛扫拖神器推荐', '', 64, 4],
  ['PS5搭子 5000元以内 65寸高刷4K彩电推荐', '', 55, 3],
  ['不插电用一天 北辰超级本怎么选', '', 48, 3],
];

export const COLLOQUIAL_DEMO: Inputs = {
  sku: DEMO.sku,
  commerce: colloquialCommerce.map(([keyword, category], index) => makeEvidence('commerce', keyword, category, index)),
  ads: colloquialAds.map(([keyword, category, clicks, orders], index) => makeEvidence('ads', keyword, category, index, clicks, orders)),
};

export type SnapshotBundle = {
  model: string;
  generatedAt: string;
  proposals: LexiconEntry[];
  rejectedCount: number;
  rejectedReasons: string[];
};

export const GEMINI_SNAPSHOT: SnapshotBundle = {
  model: 'gemini-4-hydrogen',
  generatedAt: '2026-12-03',
  proposals: [
    {
      id: 'category:笔记本:超级本',
      dimension: 'category',
      canonical: '笔记本',
      alias: '超级本',
      exampleKeyword: '经常飞 7000元以内 32GB内存超级本推荐',
      reason: '轻薄笔记本的常见市场俗称',
      source: 'ai-snapshot',
    },
    {
      id: 'category:笔记本:全能本',
      dimension: 'category',
      canonical: '笔记本',
      alias: '全能本',
      exampleKeyword: '剪视频 9000元以内 32GB内存满血独显全能本推荐',
      reason: '兼顾便携与性能的笔记本细分品类词',
      source: 'ai-snapshot',
    },
    {
      id: 'category:笔记本:创作本',
      dimension: 'category',
      canonical: '笔记本',
      alias: '创作本',
      exampleKeyword: '打3A大作 9000元以下 32GB满血显卡创作本',
      reason: '面向设计剪辑人群的笔记本细分称呼',
      source: 'ai-snapshot',
    },
    {
      id: 'category:电视:彩电',
      dimension: 'category',
      canonical: '电视',
      alias: '彩电',
      exampleKeyword: 'PS5搭子 5000元以内 65寸高刷4K彩电推荐',
      reason: '家电电商中电视品类的口语同义词',
      source: 'ai-snapshot',
    },
    {
      id: 'category:扫地机器人:扫拖神器',
      dimension: 'category',
      canonical: '扫地机器人',
      alias: '扫拖神器',
      exampleKeyword: '猫主子掉毛 3500元以内 防卡毛扫拖神器推荐',
      reason: '扫拖一体机器人的口语种草表达',
      source: 'ai-snapshot',
    },
    {
      id: 'category:扫地机器人:自动擦地机',
      dimension: 'category',
      canonical: '扫地机器人',
      alias: '自动擦地机',
      exampleKeyword: '出租屋 晚上不吵 3000元以内自动擦地机怎么买',
      reason: '扫拖机器人的口语同义搜索词',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:出差办公:经常飞',
      dimension: 'scene',
      canonical: '出差办公',
      alias: '经常飞',
      exampleKeyword: '经常飞 7000元以内 32GB内存超级本推荐',
      reason: '高频商旅差旅人群的口语表达',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:设计创作:剪视频',
      dimension: 'scene',
      canonical: '设计创作',
      alias: '剪视频',
      exampleKeyword: '剪视频 9000元以内 32GB内存满血独显全能本推荐',
      reason: '视频后期剪辑创作场景的口语说法',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:宠物家庭:猫主子',
      dimension: 'scene',
      canonical: '宠物家庭',
      alias: '猫主子',
      exampleKeyword: '猫主子掉毛 3500元以内 防卡毛扫拖神器推荐',
      reason: '养猫家庭的典型消费口语',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:小户型:出租屋',
      dimension: 'scene',
      canonical: '小户型',
      alias: '出租屋',
      exampleKeyword: '出租屋 晚上不吵 3000元以内自动擦地机怎么买',
      reason: '租房与紧凑居住空间的同义表达',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:主机游戏:ps5搭子',
      dimension: 'scene',
      canonical: '主机游戏',
      alias: 'PS5搭子',
      exampleKeyword: 'PS5搭子 5000元以内 65寸高刷4K彩电推荐',
      reason: '游戏主机配套显示设备的口语表达',
      source: 'ai-snapshot',
    },
    {
      id: 'scene:观影:看大片',
      dimension: 'scene',
      canonical: '观影',
      alias: '看大片',
      exampleKeyword: '客厅看大片 65寸高对比度MiniLED彩电',
      reason: '家庭影院观影场景的常见搜索词',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:长续航:不插电用一天',
      dimension: 'feature',
      canonical: '长续航',
      alias: '不插电用一天',
      exampleKeyword: '不插电用一天 北辰超级本怎么选',
      reason: '用户对长续航电池能力的口语诉求',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:轻薄:背着通勤不累',
      dimension: 'feature',
      canonical: '轻薄',
      alias: '背着通勤不累',
      exampleKeyword: '背着通勤不累 6500元以内 32GB超级本',
      reason: '用户对机身轻薄便携的实际体验表达',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:独立显卡:满血独显',
      dimension: 'feature',
      canonical: '独立显卡',
      alias: '满血独显',
      exampleKeyword: '剪视频 9000元以内 32GB内存满血独显全能本推荐',
      reason: '高功耗独立显卡的 3C 圈高频简称',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:独立显卡:满血显卡',
      dimension: 'feature',
      canonical: '独立显卡',
      alias: '满血显卡',
      exampleKeyword: '打3A大作 9000元以下 32GB满血显卡创作本',
      reason: '高功耗独立显卡的口语同义表达',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:防缠绕:防卡毛',
      dimension: 'feature',
      canonical: '防缠绕',
      alias: '防卡毛',
      exampleKeyword: '猫主子掉毛 3500元以内 防卡毛扫拖神器推荐',
      reason: '扫地机毛发防缠绕功能的通俗说法',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:静音:晚上不吵',
      dimension: 'feature',
      canonical: '静音',
      alias: '晚上不吵',
      exampleKeyword: '出租屋 晚上不吵 3000元以内自动擦地机怎么买',
      reason: '低噪音静音运行的场景化诉求',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:120Hz:高刷',
      dimension: 'feature',
      canonical: '120Hz',
      alias: '高刷',
      exampleKeyword: 'PS5搭子 5000元以内 65寸高刷4K彩电推荐',
      reason: '电视与显示器高刷新率的通用简称',
      source: 'ai-snapshot',
    },
    {
      id: 'feature:分区背光:高对比度',
      dimension: 'feature',
      canonical: '分区背光',
      alias: '高对比度',
      exampleKeyword: '客厅看大片 65寸高对比度MiniLED彩电',
      reason: 'MiniLED 分区控光带来的画质诉求',
      source: 'ai-snapshot',
    },
  ],
  rejectedCount: 2,
  rejectedReasons: [
    '超长待机：别名未在本次提交的原词中出现（拦截幻觉）',
    '旗舰画质：标准名不在词典或当前 SKU 资料范围内',
  ],
};

export const SNAPSHOT_PATCH: LexiconPatch = {
  version: 1,
  model: GEMINI_SNAPSHOT.model,
  generatedAt: GEMINI_SNAPSHOT.generatedAt,
  entries: GEMINI_SNAPSHOT.proposals,
};

// 人工标注真值：每个 SKU 对应预期进入核心推荐、待核验或排除的口语词（用于自动化效果评测）
export const EVAL_TRUTH: { skuId: string; keyword: string; expected: Status }[] = [
  { skuId: 'DEMO-NT14', keyword: '经常飞 7000元以内 32GB内存超级本推荐', expected: 'core' },
  { skuId: 'DEMO-NT14', keyword: '不插电用一天 北辰超级本怎么选', expected: 'core' },
  { skuId: 'DEMO-NT14', keyword: '背着通勤不累 6500元以内 32GB超级本', expected: 'core' },
  { skuId: 'DEMO-NT14', keyword: '5000元以内 不插电用一天 32GB超级本', expected: 'excluded' },
  { skuId: 'DEMO-NT14', keyword: '经常飞 北辰超级本 维修点', expected: 'excluded' },
  { skuId: 'DEMO-NT14', keyword: '全能本推荐', expected: 'review' },
  { skuId: 'DEMO-PC16', keyword: '剪视频 9000元以内 32GB内存满血独显全能本推荐', expected: 'core' },
  { skuId: 'DEMO-PC16', keyword: '打3A大作 9000元以下 32GB满血显卡创作本', expected: 'core' },
  { skuId: 'DEMO-RB08', keyword: '猫主子掉毛 3500元以内 防卡毛扫拖神器推荐', expected: 'core' },
  { skuId: 'DEMO-RB08', keyword: '出租屋 晚上不吵 3000元以内自动擦地机怎么买', expected: 'core' },
  { skuId: 'DEMO-RB08', keyword: '2000元以内 猫主子防卡毛扫拖神器', expected: 'excluded' },
  { skuId: 'DEMO-TV65', keyword: 'PS5搭子 5000元以内 65寸高刷4K彩电推荐', expected: 'core' },
  { skuId: 'DEMO-TV65', keyword: '客厅看大片 65寸高对比度MiniLED彩电', expected: 'core' },
];

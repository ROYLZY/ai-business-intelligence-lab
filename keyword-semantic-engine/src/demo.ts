import type { Evidence, Inputs, Slot } from './types.ts';

const sku: Inputs['sku'] = [
  { id: 'DEMO-NT14', title: '北辰 Flow 14 轻薄笔记本', category: '笔记本', brand: '北辰', price: 6299,
    features: ['32GB 内存', '1TB 固态', '轻薄', '长续航', 'Type-C', '集成显卡'], scenes: ['出差办公', '学习办公'], aliases: ['Flow 14'] },
  { id: 'DEMO-PC16', title: '纸舟 Pro 16 创作笔记本', category: '笔记本', brand: '纸舟', price: 8599,
    features: ['32GB 内存', '1TB 固态', 'RTX 4060', '独立显卡'], scenes: ['设计创作', '游戏'], aliases: ['Pro 16'] },
  { id: 'DEMO-RB08', title: '青岑 R8 扫拖机器人', category: '扫地机器人', brand: '青岑', price: 2999,
    features: ['防缠绕', '静音', '自动集尘', '扫拖一体', '自动避障'], scenes: ['宠物家庭', '小户型'], aliases: ['青岑R8'] },
  { id: 'DEMO-TV65', title: '光谱 V65 MiniLED 电视', category: '电视', brand: '光谱', price: 4599,
    features: ['65 英寸', 'MiniLED', '4K', '120Hz', 'HDMI 2.1', '分区背光'], scenes: ['观影', '主机游戏'], aliases: ['光谱V65'] },
];

const commerce: [string, string][] = [
  ['出差办公 7000元以内 32GB内存轻薄笔记本推荐', '笔记本'],
  ['6200到6800元 出差用长续航笔记本', '笔记本'],
  ['6500元以内的轻薄笔记本', '笔记本'],
  ['北辰轻薄笔记本 Type-C 接口', '笔记本'],
  ['出差办公笔记本怎么选', '笔记本'],
  ['北辰 Flow 14 哪里买', '笔记本'],
  ['学习办公 32GB内存笔记本推荐', '笔记本'],
  ['7000元以内 笔记本电脑 Type-C 轻薄', '笔记本'],
  ['1TB固态办公笔记本推荐', '笔记本'],
  ['笔记本电脑', '笔记本'],
  ['8000元以内的3D建模笔记本', '笔记本'],
  ['9000元以下 3D建模 32GB内存独显笔记本', '笔记本'],
  ['纸舟 Pro 16 RTX4060 1TB 笔记本', '笔记本'],
  ['剪辑 32GB内存 1TB 笔记本推荐', '笔记本'],
  ['RTX4060 笔记本哪里买', '笔记本'],
  ['5000元以内 32GB轻薄笔记本', '笔记本'],
  ['16GB内存轻薄笔记本推荐', '笔记本'],
  ['北辰 Flow14 售后维修', '笔记本'],
  ['120Hz轻薄笔记本电脑怎么选', '笔记本'],
  ['戴尔轻薄笔记本推荐', '笔记本'],
  ['租房小户型静音扫地机器人推荐', '扫地机器人'],
  ['3000元以内自动集尘扫地机器人怎么买', '扫地机器人'],
  ['宠物毛发防缠绕扫地机器人', '扫地机器人'],
  ['宠物家庭 3500元以内 防缠绕扫拖机器人推荐', '扫地机器人'],
  ['不要自动集尘的扫地机器人', '扫地机器人'],
  ['青岑R8 自动避障扫地机器人在哪里买', '扫地机器人'],
  ['低矮机身扫地机器人推荐', '扫地机器人'],
  ['65英寸 5000元内电视怎么选', '电视'],
  ['主机游戏 HDMI2.1 120Hz电视推荐', '电视'],
  ['家庭影院 MiniLED 分区背光电视', '电视'],
  ['光谱V65 65寸4K电视', '电视'],
  ['65英寸电视 144Hz 购买', '电视'],
  ['75英寸4K电视哪个好', '电视'],
  ['65寸电视盒子', '电视盒子'],
];
const ads: [string, string, number, number][] = [
  ['出差办公7000元以内32GB内存轻薄笔记本推荐', '笔记本', 84, 6],
  ['6500元以内的轻薄笔记本', '笔记本', 32, 2],
  ['学习办公 32GB内存笔记本推荐', '笔记本', 41, 3],
  ['32GB内存 1TB 固态笔记本购买', '笔记本', 74, 5],
  ['北辰笔记本轻薄长续航', '笔记本', 30, 2],
  ['北辰 Flow14 轻薄笔记本 32GB内存', '笔记本', 110, 7],
  ['不带独显的轻薄笔记本 怎么选', '笔记本', 18, 0],
  ['5000元以内 32GB轻薄笔记本', '笔记本', 22, 0],
  ['9000元以下 3D建模 32GB内存独显笔记本', '笔记本', 67, 4],
  ['RTX4060 笔记本哪里买', '笔记本', 35, 2],
  ['纸舟笔记本 32GB内存 RTX4060', '笔记本', 49, 3],
  ['青岑扫地机器人 自动集尘推荐', '扫地机器人', 68, 5],
  ['宠物毛发防缠绕扫地机器人', '扫地机器人', 54, 3],
  ['租房小户型静音扫地机器人推荐', '扫地机器人', 61, 4],
  ['主机游戏 HDMI2.1 120Hz电视推荐', '电视', 39, 2],
  ['65寸4K MiniLED电视推荐', '电视', 100, 6],
  ['家庭影院 MiniLED 分区背光电视', '电视', 30, 1],
];

const period = '演示统计周期';
const makeEvidence = (source: 'commerce' | 'ads', keyword: string, category: string, i: number,
  clicks: number | null = null, orders: number | null = null): Evidence => ({
  source, keyword, category, row: i + 2, file: source === 'commerce' ? '商智样例.csv' : '京准通样例.csv',
  sheet: '文件', period, scope: source === 'ads' ? '演示推广单元' : '',
  signal: source === 'commerce' ? String(i + 1) : '', clicks, orders, orderLabel: orders === null ? '' : '成交订单数',
});

export const DEMO: Inputs = {
  sku,
  commerce: commerce.map(([text, category], index) => makeEvidence('commerce', text, category, index)),
  ads: ads.map(([text, category, clicks, orders], index) => makeEvidence('ads', text, category, index, clicks, orders)),
};

export const TEMPLATES: Record<Slot, (string | number | null)[][]> = {
  commerce: [['搜索词', '类目', '统计周期', '排名'],
    ...DEMO.commerce.map(row => [row.keyword, row.category, row.period, row.signal])],
  ads: [['推广关键词', '类目', '统计周期', '推广单元', '点击量', '成交订单数'],
    ...DEMO.ads.map(row => [row.keyword, row.category, row.period, row.scope, row.clicks, row.orders])],
  sku: [['SKU ID', '商品名称', '品类', '品牌', '可售价格', '配置与卖点', '适用场景', '型号与同义名'],
    ...sku.map(item => [item.id, item.title, item.category, item.brand, item.price, item.features.join('｜'), item.scenes.join('｜'), item.aliases.join('｜')])],
};

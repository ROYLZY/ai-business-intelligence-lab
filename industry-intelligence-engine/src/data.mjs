import { commerceIndustries } from './commerce-industries.mjs';

export const AS_OF = '2026-11-29';
export const MODEL_VERSION = '0.1.0';
export const DIMENSIONS = [
  { id: 'heat', label: '信息热度', weight: 20 },
  { id: 'momentum', label: '增长速度', weight: 20 },
  { id: 'reach', label: '影响范围', weight: 15 },
  { id: 'value', label: '商业价值', weight: 25 },
  { id: 'evidence', label: '证据可靠性', weight: 20 },
];
export const PESTEL = [
  ['P', '政策', '补贴、政府采购或产业政策'],
  ['E', '经济', '价格带、渠道和资本投入'],
  ['S', '社会', '消费者需求和采购习惯'],
  ['T', '技术', '性能、成本和技术供给'],
  ['Env', '环境', '资源消耗和循环利用'],
  ['L', '法规', '产品标准、数据及合规要求'],
];
export const CHANNELS = ['全部信号', '消费', '技术', '资本', '政策'];
export const INDUSTRY_GROUPS = ['电商经营', '数码科技'];
export const HORIZONS = [
  { label: '短期', months: 6, sensitivity: .6 },
  { label: '中期', months: 18, sensitivity: 1 },
  { label: '长期', months: 36, sensitivity: 1.4 },
];
export const SCENARIOS = [
  { id: 'base', label: '基准', adjustment: 0 },
  { id: 'up', label: '上行', adjustment: 1 },
  { id: 'down', label: '下行', adjustment: -1 },
];

const profiles = {
  retail: { label: '零售样本', organization: 'retail', quality: 88, reference: 28 },
  panel: { label: '消费者样本', organization: 'panel', quality: 82, reference: 23 },
  vendor: { label: '供应链样本', organization: 'vendor', quality: 76, reference: 18 },
  lab: { label: '应用测试样本', organization: 'lab', quality: 93, reference: 18 },
  capital: { label: '投融资样本', organization: 'capital', quality: 78, reference: 16 },
  policy: { label: '政策材料样本', organization: 'policy', quality: 96, reference: 16 },
  'policy-reprint': { label: '活动材料转载样本', organization: 'policy', quality: 62, reference: 16 },
  forum: { label: '行业社区样本', organization: 'forum', quality: 47, reference: 30 },
  service: { label: '设备运维样本', organization: 'service', quality: 82, reference: 17 },
  search: { label: '独立检索面板样本', organization: 'search', quality: 87, reference: 25 },
  order: { label: '独立零售订单样本', organization: 'order', quality: 91, reference: 20 },
  channel: { label: '渠道经营样本', organization: 'channel', quality: 81, reference: 17 },
  media: { label: '内容渠道样本', organization: 'media', quality: 85, reference: 22 },
};
function source(id, counts, stance, observation) {
  return { id, ...profiles[id], counts, stance, observation };
}

export const industries = [
  {
    id: 'edge-ai', name: '端侧 AI 终端', group: '数码科技', scope: '中国 · 个人计算设备',
    market: { growth: 24, penetration: 11, standardized: false },
    segments: ['轻薄本', '商用本', '工作站', '渠道', '软件生态', '上游硬件'],
    signals: [
      {
        id: 'offline', channel: '技术', factors: ['T', 'L', 'E'],
        title: '离线工作流成为采购验证项',
        change: '部分商用客户开始验证断网情况下的会议转写和文档检索，采购要求逐渐涉及工作流和数据留存。',
        driver: '数据留存要求与本地推理可用性',
        drivers: [
          ['T', '本地推理覆盖常用任务', '应用测试覆盖了断网会议转写和本机文档检索。', ['lab']],
          ['L', '数据留存进入采购条件', '政策材料样本显示，部分场景明确了本机留存。', ['policy']],
          ['E', '交付与运维成本仍有阻力', '供应链样本中的部署和适配费用随软件环境变化。', ['vendor']],
        ],
        affected: ['轻薄本', '商用本', '渠道', '软件生态', '上游硬件'],
        value: { upside: 88, applicability: 91, rationale: '直接影响商用入围和产品差异化，可用现有设备验证任务完成率。' },
        sources: [
          source('lab', [8,9,10,10,11,12,12,13,15,17,19,20], '支持', '端上应用的离线转写及检索通过测试的样本增多。'),
          source('policy', [6,6,7,7,8,8,9,9,10,12,13,14], '支持', '样本中出现要求本地留存的场景和设备配置描述。'),
          source('vendor', [6,7,7,8,8,8,9,9,10,11,12,12], '反例', '驱动和应用环境差异提高了离线部署成本。'),
        ],
        base: [14, 30, 47], band: [9, 17, 26],
        assumptions: { base: '转写和检索先在标准环境可用，采购采用有序放量。', up: '关键应用部署成本下降，更多厂商提供一致的离线体验。', down: '兼容与运维限制持续，采购仍以单点试验为主。' },
        action: { owner: '商用产品与算法团队', title: '试点两项离线任务的单位成本', plan: '用 20 台设备试跑转写和检索，对照云端任务完成率与处理时间。', metric: '完成率 ≥ 90%，中位处理时间增长 ≤ 15%。', stop: '四周后复测。若兼容性越线，限定试点机型。' },
      },
      {
        id: 'memory', channel: '消费', factors: ['S', 'E', 'T'],
        title: '内存配置成为升级考虑因素',
        change: '比较端侧应用时，部分用户开始追问多任务和本地模型同时运行需要多少内存。',
        driver: '本地模型与多任务并行',
        drivers: [
          ['S', '需求由参数转向任务组合', '消费者样本的提问包含多任务并行和本地工作流。', ['panel']],
          ['E', '升级溢价约束采用', '零售样本中，内存档位的售价拉开。', ['retail']],
        ],
        affected: ['轻薄本', '商用本', '渠道', '上游硬件'],
        value: { upside: 78, applicability: 75, rationale: '影响配置结构和单机贡献，但配置成本需要与转化趋势一起测试。' },
        sources: [
          source('panel', [10,10,11,12,12,13,13,13,15,15,17,19], '支持', '多任务与内存配置组合的咨询增加。'),
          source('retail', [12,12,13,14,14,14,15,15,16,17,19,22], '支持', '新配置的上线数量及对照询问增多。'),
        ],
        base: [8, 18, 28], band: [7, 12, 19],
        assumptions: { base: '常见工作流带动部分配置升级。', up: '模型应用扩展，内存溢价下降。', down: '内存价格上升，兼容配置选择趋于保守。' },
        action: { owner: '品类与渠道团队', title: '对照两档内存的任务体验和贡献', plan: '在同渠道保持活动力度一致，分别记录任务通过率与单机贡献。', metric: '进阶配置单机贡献为正，且比基础档转化下降 ≤ 1 个百分点。', stop: '一个活动周期后处理备货与降配风险。' },
      },
      {
        id: 'runtime', channel: '资本', factors: ['E', 'T'],
        title: '适配投资向跨平台运行层集中',
        change: '软件适配的投融资主题逐渐集中在模型部署和跨设备兼容，应用层仍在寻找可复用的付费场景。',
        driver: '重复适配的工程成本',
        drivers: [
          ['E', '共用部署减少重复适配', '投融资样本的研究项目更多涉及模型部署。', ['capital']],
          ['T', '运行时差异尚待统一', '应用测试中，不同算力和操作系统组合表现存在差异。', ['lab']],
        ],
        affected: ['工作站', '商用本', '软件生态', '上游硬件'],
        value: { upside: 79, applicability: 62, rationale: '存在降低研发成本的潜力，供应商依赖与兼容边界仍待验证。' },
        sources: [
          source('capital', [4,5,5,5,6,6,6,7,7,8,9,10], '支持', '投融资样本对跨设备部署平台的关注增加。'),
          source('lab', [7,7,7,8,8,8,9,9,10,10,11,11], '支持', '更多测试组合需要共用部署与兼容检查。'),
        ],
        base: [6, 17, 30], band: [6, 12, 20],
        assumptions: { base: '兼容性逐步提高，但仍靠典型设备打通。', up: '主流环境支持统一工具链，维护成本下降。', down: '供应商实现持续分化，运行层复用有限。' },
        action: { owner: '架构与合作伙伴团队', title: '用两种运行环境核算适配成本', plan: '复跑同一任务组合，对照开发投入、性能与回退成本。', metric: '单应用新增适配工时下降 ≥ 20%，关键任务保持通过。', stop: '一个迭代周期后复核平台依赖。' },
      },
      {
        id: 'retention', channel: '政策', factors: ['P', 'L', 'Env'],
        title: '采购开始追问设备全周期影响',
        change: '模拟样本出现关于能耗、设备替换和数据擦除的集中讨论。部分来源近期才纳入采集。',
        driver: '采购合规和设备全周期成本',
        drivers: [
          ['P', '采购材料新增全周期议题', '政策材料样本刚纳入相关资料，历史基线为零。', ['policy']],
          ['L', '退出后数据可擦除', '行业社区讨论设备处置后的数据擦除记录。', ['forum']],
          ['Env', '日常用电纳入复核', '能耗条件与适用场景暂无连续样本。', ['policy']],
        ],
        affected: ['商用本', '渠道', '工作站'],
        value: { upside: 65, applicability: 60, rationale: '可能影响采购门槛，需明确要求和实际成本。' },
        sources: [
          source('policy', [0,0,0,0,0,0,0,0,3,4,5,7], '支持', '模拟样本首次出现全周期管理条目，早期有效观察为零。'),
          source('forum', [1,1,1,1,2,1,2,2,3,7,9,12], '中性', '关注度提高，采购约束尚待原文件核查。'),
        ],
        base: [2, 8, 18], band: [5, 10, 17],
        assumptions: { base: '部分采购评估将记录生命周期条目。', up: '形成清楚的产品和证明文件口径。', down: '材料仍停留在倡议和讨论层面。' },
        action: { owner: '合规与商用销售团队', title: '核查全周期条目的适用范围', plan: '存档采购原文及数据擦除、能耗字段。', metric: '获得两套独立材料，明确设备类别和证明条件。', stop: '到下个采购周期更新材料覆盖。' },
      },
    ],
  },
  ...commerceIndustries(source),
];

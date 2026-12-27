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
export const INDUSTRY_GROUPS = ['标杆赛道', '电商经营', '数码科技'];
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
    id: 'proart16-ai-creator',
    name: '创16 · AI 专业创作本',
    group: '标杆赛道',
    scope: '中国 · 超旗舰 AI 创作本（¥28,999–39,999）',
    market: { growth: 32, penetration: 9, standardized: false },
    segments: ['本地大模型', 'AI 智能体', 'AI 生图剪辑', '企业隐私办公', '高客单渠道', '软件生态'],
    signals: [
      {
        id: 'proart-memory-ai',
        channel: '消费',
        factors: ['S', 'T', 'E'],
        title: '64G / 128G 统一内存跑本地大模型成为高客单核心卖点',
        change: '创作者与开发者搜索从泛配置词转向「Qwen 32B / DeepSeek / Ollama / ComfyUI 选 64GB 还是 128GB」，直接拉高超旗舰客单承接机会。',
        driver: '本地多模型并行与大内存刚需分化',
        drivers: [
          ['S', '真实搜索高度场景化', '独立检索面板样本中，具体工具词与容量对比问句连续四周走强。', ['search']],
          ['T', '统一内存打破显存上限', '应用测试样本验证 128GB 统一内存可同时承载长上下文推理与 AI 生图。', ['lab']],
          ['E', '高客单决策周期偏长', '渠道经营样本显示 3 万元档需实机演示与分期免息降低观望。', ['channel']],
        ],
        affected: ['本地大模型', 'AI 生图剪辑', '高客单渠道', '软件生态'],
        value: { upside: 94, applicability: 92, rationale: '直击创16 RTX Spark 64G/128G 双版本差异化定价与关键词投流核心。' },
        sources: [
          source('search', [11,12,13,14,14,15,16,17,21,23,26,29], '支持', '64GB/128GB 统一内存与本地跑模型长尾检索快速放大。'),
          source('lab', [8,9,9,10,11,11,12,13,16,18,20,22], '支持', '端侧本地推理与 4K 剪辑并行实测通过率稳步提升。'),
          source('channel', [9,9,10,10,11,11,12,12,14,15,16,17], '反例', '¥28,999–39,999 高客单门槛拉长首次下单决策链路。'),
        ],
        base: [16, 34, 52],
        band: [10, 18, 28],
        assumptions: {
          base: '头部 AI 开发者与专业创作人群率先转化，128G 顶配带动品牌溢价。',
          up: '本地智能体与 4K AI 工作流普及，64G/128G 成为专业创作本新基准。',
          down: '高客单观望情绪加重，转化集中在核心种子技术圈层。',
        },
        action: {
          owner: '京东流量与品类运营团队',
          title: '按 64G / 128G 分层投放创作者高意图场景词包',
          plan: '将「本地大模型 / ComfyUI / 私有知识库」优先定向 128GB 版，将「AI 开发 / 辅助修图 / 4K 剪辑」定向 64GB 版，商详首屏放对比选型表。',
          metric: '高意图场景词结算 ROI 保持高位，64G/128G 分流后询单转化率提升 ≥ 15%。',
          stop: '连续两周复盘词包点击与转化，若单组词无成交即刻暂停扩量。',
        },
      },
      {
        id: 'proart-privacy-agent',
        channel: '技术',
        factors: ['T', 'L', 'S'],
        title: '合同与代码「不出本机」的离线知识库与 AI Agent 需求起量',
        change: '企业法务、财务、研发与外拍团队开始寻找断网可用、数据不上传云端的本地 RAG 问答与 AI 代码助手笔记本。',
        driver: '企业数据安全红线与离线智能体成熟',
        drivers: [
          ['L', '数据留存成为硬门槛', '政策材料样本中，政企与专业服务客户明确要求合同与代码留在本地。', ['policy']],
          ['T', '离线知识库可用度跨过拐点', '应用测试样本覆盖 PDF 问答、会议转写与本地代码补全。', ['lab']],
          ['S', '移动办公场景需要便携实机', '消费者样本对「出差没网也能做文档总结」的关注持续升温。', ['panel']],
        ],
        affected: ['本地大模型', 'AI 智能体', '企业隐私办公', '高客单渠道'],
        value: { upside: 90, applicability: 88, rationale: '避开纯参数内卷，直接切中 B 端小团队与高净值专业用户付费痛点。' },
        sources: [
          source('lab', [7,8,9,9,10,11,11,12,15,17,19,21], '支持', '离线 RAG、PDF 问答与本地代码助手实测场景数量增加。'),
          source('policy', [6,7,7,8,8,9,9,10,12,13,15,16], '支持', '行业合规材料强调客户资料与核心代码本地化处理。'),
          source('panel', [9,10,10,11,11,12,12,13,14,15,16,17], '反例', '部分普通办公用户对本地部署配置门槛仍有顾虑。'),
        ],
        base: [14, 30, 48],
        band: [8, 16, 25],
        assumptions: {
          base: '研发、金融、设计与咨询从业者率先采用离线 AI 办公工作流。',
          up: '开箱即用的本地智能体软件普及，大幅降低非技术用户上手门槛。',
          down: '部署与维护门槛未能下降，采购停留在极客与企业试点阶段。',
        },
        action: {
          owner: '品牌内容与电商详情页团队',
          title: '上线「断网演示 3 大隐私场景」短视频与商详承接卡',
          plan: '用创16 实拍「断网查合同 / 本地代码补全 / 外拍离线整理 4K 素材」三段 30 秒实机视频，嵌入京东主图与直播间循环演示。',
          metric: '商详停留时长提升 ≥ 20%，隐私办公类长尾词转化高于大盘均值。',
          stop: '投放 14 天后对比带实机演示与纯参数主图的净成交贡献。',
        },
      },
      {
        id: 'proart-arm-ecosystem',
        channel: '资本',
        factors: ['E', 'T'],
        title: 'Windows Arm 与专业创作插件生态加速适配，兼容核验仍是关键顾虑',
        change: '生态资金正流向跨架构推理框架与主流软件原生适配，但用户下单前高频追问 Photoshop、Premiere、达芬奇插件及 CUDA 兼容情况。',
        driver: '新架构算力红利与存量插件兼容摩擦并存',
        drivers: [
          ['E', '生态资本加码跨平台运行层', '投融资样本显示端侧推理部署与工具链融资占比提升。', ['capital']],
          ['T', '第三方插件兼容引发售前顾虑', '设备运维样本记录多起关于专业软件插件与运行环境适配的售前咨询。', ['service']],
        ],
        affected: ['AI 生图剪辑', '软件生态', '高客单渠道'],
        value: { upside: 76, applicability: 84, rationale: '提前消除兼容顾虑可直接降低高客单退货率并提升客服转化效率。' },
        sources: [
          source('capital', [5,5,6,6,7,7,8,8,9,10,11,12], '支持', '跨架构 AI 运行层与原生生态适配投入持续增加。'),
          source('service', [7,7,8,8,9,9,10,10,12,13,14,15], '反例', '售前高频询问达芬奇、PS/PR 第三方插件及 Python 环境兼容。'),
        ],
        base: [7, 19, 32],
        band: [6, 13, 21],
        assumptions: {
          base: '核心主流创作软件逐步完善原生适配，但小众插件仍需核验清单。',
          up: '主流 Adobe / 达芬奇插件与端侧推理工具链全面打通，转化摩擦消除。',
          down: '关键第三方插件适配滞后，拉高高客单退货风险。',
        },
        action: {
          owner: '产品运营与客服协同团队',
          title: '制作《创16 RTX Spark 常用软件与模型实测兼容清单》',
          plan: '覆盖 Ollama、llama.cpp、ComfyUI、PS/PR/Lightroom、达芬奇与 Blender 的实测版本与配置指引，置入客服快捷回复与商品问答。',
          metric: '兼容性相关咨询转化率提升，因软件不兼容导致的退货占比低于 2%。',
          stop: '按月随软件版本更新清单，若核心插件适配变化即刻同步修正。',
        },
      },
      {
        id: 'proart-policy-subsidy',
        channel: '政策',
        factors: ['P', 'L', 'Env'],
        title: '超旗舰 AI 终端能效、国补限额与政企采购口径出现集中讨论',
        change: '近期出现关于高客单 AI 笔记本国补叠加规则、企业采购能效标准与数据擦除证明的讨论，但独立连续监测来源尚不足。',
        driver: '阶段性补贴政策与企业合规采购窗口',
        drivers: [
          ['P', '国补与以旧换新细则变动快', '政策材料样本近期刚纳入新一轮补贴适用口径，历史对照缺周。', ['policy']],
          ['L', '政企采购强调安全与处置规范', '活动材料转载样本与原政策同源，按口径自动去重。', ['policy-reprint']],
          ['Env', '高能效低噪音成为办公采购加分项', '行业社区讨论整机功耗与散热表现，仍缺独立零售验证。', ['forum']],
        ],
        affected: ['企业隐私办公', '高客单渠道'],
        value: { upside: 70, applicability: 68, rationale: '若补贴与政企采购落地可显著降低客单门槛，需核验真实生效范围。' },
        sources: [
          source('policy', [null,null,4,5,5,6,6,7,9,10,11,12], '支持', '近期新增高算力终端采购与补贴口径，前两周采集缺口。'),
          source('forum', [8,9,9,10,10,11,11,11,13,14,16,18], '支持', '社区热议国补封顶金额与 12 期免息叠加方案。'),
          source('policy-reprint', [3,4,4,5,5,6,6,6,8,9,10,11], '支持', '渠道活动页转述同一政策口径，已按同源自动去重。'),
        ],
        base: [4, 10, 18],
        band: [5, 11, 18],
        assumptions: {
          base: '补贴与免息仍以地方/平台阶段性活动为主，需按周核对落地细则。',
          up: '高算力 AI 终端纳入专项企业采购或更高档位补贴。',
          down: '补贴上限保持不变，高客单主要依靠产品力与分期承接。',
        },
        action: {
          owner: '平台政策与渠道运营团队',
          title: '核验各省市国补叠加与 12 期免息实际承接效果',
          plan: '持续跟踪官方政策原文与京东平台实付规则，补齐两个独立可比来源后再决定大促资源倾斜。',
          metric: '补齐两套独立可比来源且综合分达线后升级为优先验证。',
          stop: '下一个政策窗口复核，来源未补齐前保持观察。',
        },
      },
    ],
  },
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

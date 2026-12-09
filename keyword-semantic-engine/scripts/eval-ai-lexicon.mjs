import { EVAL_TRUTH, SNAPSHOT_PATCH } from '../src/ai-snapshot.ts';
import { DEMO } from '../src/demo.ts';
import { summarizeDiff } from '../src/lexicon.ts';
import { analyze } from '../src/semantics.ts';

function evaluate(analysis) {
  let coreExpected = 0;
  let coreRecalled = 0;
  let falseCore = 0;
  let exactMatched = 0;

  for (const truth of EVAL_TRUTH) {
    const sku = analysis.bySku.find(item => item.sku.id === truth.skuId);
    let actual = 'missing';
    for (const status of ['core', 'review', 'excluded']) {
      if (sku?.rows[status].some(row => row.keyword === truth.keyword)) {
        actual = status;
        break;
      }
    }
    if (truth.expected === 'core') {
      coreExpected++;
      if (actual === 'core') coreRecalled++;
    } else if (actual === 'core') {
      falseCore++;
    }
    if (actual === truth.expected) exactMatched++;
  }

  const totalCorePredicted = coreRecalled + falseCore;
  const recall = coreExpected ? (coreRecalled / coreExpected) * 100 : 0;
  const precision = totalCorePredicted ? (coreRecalled / totalCorePredicted) * 100 : 100;
  const accuracy = (exactMatched / EVAL_TRUTH.length) * 100;
  return { coreExpected, coreRecalled, falseCore, exactMatched, total: EVAL_TRUTH.length, recall, precision, accuracy };
}

const before = analyze(DEMO);
const after = analyze(DEMO, SNAPSHOT_PATCH);
const diff = summarizeDiff(before, after);
const baseMetrics = evaluate(before);
const aiMetrics = evaluate(after);

console.log('=== 创16 RTX Spark 真实搜索词评测（AI 提议 + 规则裁决）===');
console.log(`评测样本：${baseMetrics.total} 条标注真值（含 ${baseMetrics.coreExpected} 条应入核心词、2 条容量互斥排除词、2 条跨品牌/泛词待核验）`);
console.log(`补丁词条：${SNAPSHOT_PATCH.entries.length} 条（模型：${SNAPSHOT_PATCH.model}，日期：${SNAPSHOT_PATCH.generatedAt}）`);
console.log(`基线规则：核心词召回 ${baseMetrics.coreRecalled}/${baseMetrics.coreExpected} (${baseMetrics.recall.toFixed(1)}%) | 核心词精确率 ${baseMetrics.precision.toFixed(1)}% | 三分类一致 ${baseMetrics.exactMatched}/${baseMetrics.total} (${baseMetrics.accuracy.toFixed(1)}%)`);
console.log(`接入 AI：核心词召回 ${aiMetrics.coreRecalled}/${aiMetrics.coreExpected} (${aiMetrics.recall.toFixed(1)}%) | 核心词精确率 ${aiMetrics.precision.toFixed(1)}% | 三分类一致 ${aiMetrics.exactMatched}/${aiMetrics.total} (${aiMetrics.accuracy.toFixed(1)}%)`);
console.log(`全局变化：128GB 核心推荐 ${before.bySku[0].counts.core} → ${after.bySku[0].counts.core} (+${diff.addedCore})，状态跃迁 ${diff.transitions.length} 条，误入核心词 ${aiMetrics.falseCore} 条。`);

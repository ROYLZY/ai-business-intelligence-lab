import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO, TEMPLATES } from '../src/demo.ts';
import { autoMap, bestSheet, convert, headerRow, readSheets } from '../src/import-data.ts';
import { analyze } from '../src/semantics.ts';
import type { Evidence, Sku } from '../src/types.ts';

test('ProArt 16 Spark demo candidates are deduplicated without losing dual-source evidence', () => {
  const result = analyze(DEMO);
  assert.equal(result.candidateCount, 72);
  assert.equal(result.commonCount, 25);
  const [sku128, sku64] = result.bySku;
  assert.equal(sku128.sku.id, '100323052965');
  assert.equal(sku64.sku.id, '100422325824');
  const topDual = sku128.rows.core.find(row => row.keyword.includes('64GB 和 128GB 跑本地 AI'));
  assert.ok(topDual);
  assert.deepEqual(topDual.evidence.map(x => x.source), ['commerce', 'ads']);
  assert.ok(sku128.counts.core >= 35);
  assert.ok(sku64.counts.core >= 30);
});

test('ProArt 16 unified memory 128GB vs 64GB, cross-brand comparison, and generic guardrails work accurately', () => {
  const [sku128, sku64] = analyze(DEMO).bySku;
  assert.ok(sku128.rows.core.some(row => row.keyword === '创16 RTX Spark 128GB 1TB'));
  assert.ok(sku128.rows.excluded.some(row => row.keyword === '创16 RTX Spark 64GB 1TB'));
  assert.ok(sku128.rows.excluded.some(row => row.keyword === '64GB 内存笔记本' && row.dimensions[3].status === 'conflict'));

  assert.ok(sku64.rows.core.some(row => row.keyword === '创16 RTX Spark 64GB 1TB'));
  assert.ok(sku64.rows.excluded.some(row => row.keyword === '创16 RTX Spark 128GB 1TB'));
  assert.ok(sku64.rows.excluded.some(row => row.keyword === '128GB 统一内存笔记本' && row.dimensions[3].status === 'conflict'));

  assert.ok(sku128.rows.review.some(row => row.keyword.includes('MacBook Pro') && row.dimensions[2].status === 'review'));
  assert.ok(sku128.rows.review.some(row => row.keyword === '笔记本电脑'));
});

test('budget, explicit SKU specs, service intent, missing prices and different merchandise follow guardrails', () => {
  const make = (keyword: string, category = '笔记本'): Evidence => ({ ...DEMO.commerce[0], keyword, category });
  const testSku: Sku[] = [
    {
      id: 'NT14', title: '测试 Flow 14 轻薄笔记本', category: '笔记本', brand: '华硕', price: 6299,
      features: ['32GB 内存', '1TB 固态', '轻薄', 'Type-C'], scenes: ['出差办公'], aliases: ['Flow 14'],
    },
    {
      id: 'RB08', title: '测试 R8 扫拖机器人', category: '扫地机器人', brand: '石头', price: 2999,
      features: ['防缠绕', '自动集尘'], scenes: ['宠物家庭'], aliases: ['测试R8'],
    },
  ];
  const result = analyze({
    sku: testSku,
    ads: [],
    commerce: [
      make('5000元以内 32GB轻薄笔记本'),
      make('16GB内存轻薄笔记本推荐'),
      make('Flow 14 售后维修'),
      make('120Hz轻薄笔记本电脑怎么选'),
      make('不要自动集尘的扫地机器人', '扫地机器人'),
      make('65寸电视盒子', '电视盒子'),
      make('7000元以内 32GB内存轻薄笔记本推荐'),
    ],
  });
  const [laptop, robot] = result.bySku;
  assert.ok(laptop.rows.excluded.some(row => row.keyword.startsWith('5000元以内') && row.reason.includes('价格')));
  assert.ok(laptop.rows.excluded.some(row => row.keyword.startsWith('16GB内存') && row.dimensions[3].status === 'conflict'));
  assert.ok(laptop.rows.excluded.some(row => row.keyword.includes('售后维修') && row.dimensions[4].status === 'conflict'));
  assert.ok(laptop.rows.review.some(row => row.keyword.includes('120Hz轻薄')));
  assert.ok(laptop.rows.excluded.some(row => row.keyword.includes('电视盒子') && row.reason.includes('品类不符')));
  assert.ok(robot.rows.excluded.some(row => row.keyword.startsWith('不要自动集尘') && row.dimensions[3].status === 'conflict'));

  const noPrice = analyze({ sku: [{ ...testSku[0], price: null }], ads: [], commerce: [make('7000元以内 32GB内存轻薄笔记本推荐')] });
  assert.ok(noPrice.bySku[0].rows.review.some(row => row.keyword.includes('7000元以内') && row.dimensions[1].status === 'review'));
});

test('model matching preserves Pro suffix, and near prices or constraints are distinct candidates', () => {
  const make = (keyword: string): Evidence => ({ ...DEMO.commerce[0], keyword });
  const sku: Sku[] = [
    { ...DEMO.sku[0], id: 'X10', aliases: ['X10'], features: ['32GB 内存', '轻薄'], scenes: ['出差办公'], price: 6299 },
    { ...DEMO.sku[0], id: 'X10-Pro', aliases: ['X10 Pro'], features: ['32GB 内存', '轻薄'], scenes: ['出差办公'], price: 6299 },
  ];
  const result = analyze({ sku, ads: [], commerce: [
    make('X10 Pro 轻薄笔记本'), make('6500元以内轻薄笔记本'), make('6500元以上轻薄笔记本'),
  ] });
  assert.equal(result.candidateCount, 3);
  assert.ok(result.bySku[0].rows.excluded.some(row => row.keyword.includes('X10 Pro') && row.reason.includes('型号')));
  assert.ok(result.bySku[1].rows.core.some(row => row.keyword.includes('X10 Pro')));
});

test('guess display sheet and header, validate missing mappings and retain original row locations', () => {
  const sheets = [{ name: '概览', rows: [['导出时间'], ['12月']] },
    { name: '关键词明细', rows: [['商智热搜报表'], [], ['搜索词', '排名', '统计周期'],
      [' 轻薄笔记本 ', '3', '11-18'], [], ['轻薄笔记本', '3', '11-18'], ['轻薄笔记本', '7', '11-25']] }];
  assert.equal(bestSheet(sheets, 'commerce'), 1);
  const sheet = sheets[1];
  const header = headerRow(sheet, 'commerce');
  assert.equal(header, 2);
  const result = convert(sheet, header, autoMap(sheet.rows[header], 'commerce'), 'commerce', '示例.csv');
  assert.equal(result.records.length, 2);
  assert.equal(result.duplicates, 1);
  assert.deepEqual((result.records as Evidence[]).map(record => [record.row, record.period]), [[4, '11-18'], [7, '11-25']]);
  assert.equal(convert(sheet, 0, { keyword: -1 }, 'commerce', '示例.csv').blocked.length, 1);
});

test('ambiguous duplicate SKU rows are quarantined and price/spec fields retain the table meaning', () => {
  const rows = TEMPLATES.sku.map(row => row.map(item => String(item ?? '')));
  rows.push([...rows[1]]);
  const conflict = [...rows[2]];
  conflict[4] = '31999';
  rows.push(conflict);
  const sheet = { name: 'SKU', rows };
  const result = convert(sheet, 0, autoMap(rows[0], 'sku'), 'sku', '产品.xlsx');
  assert.equal(result.duplicates, 1);
  assert.equal(result.skipped, 2);
  assert.equal(result.records.length, 1);
  assert.equal((result.records[0] as Sku).features[0], 'RTX Spark N1X 20 核 CPU');
});

test('CSV preserves quoted commas and plain-text SKU IDs, while malformed quoting is rejected', async () => {
  const sheets = await readSheets(new File(['\uFEFFSKU ID,商品名称,价格\n000042,"轻薄本,含套装","37,999"\n'], 'SKU.csv'));
  const sheet = sheets[0];
  const [sku] = convert(sheet, 0, autoMap(sheet.rows[0], 'sku'), 'sku', 'SKU.csv').records as Sku[];
  assert.deepEqual([sku.id, sku.title, sku.price], ['000042', '轻薄本,含套装', 37999]);
  await assert.rejects(readSheets(new File(['搜索词\n"未闭合'], '热搜.csv')), /引号/);
});

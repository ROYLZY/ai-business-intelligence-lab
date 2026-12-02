import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO, TEMPLATES } from '../src/demo.ts';
import { autoMap, bestSheet, convert, headerRow, readSheets } from '../src/import-data.ts';
import { analyze } from '../src/semantics.ts';
import type { Evidence, Sku } from '../src/types.ts';

test('demo candidates are deduplicated without losing independent source evidence', () => {
  const result = analyze(DEMO);
  assert.equal(result.candidateCount, 41);
  assert.equal(result.commonCount, 10);
  const first = result.bySku[0].rows.core[0];
  assert.ok(first.keyword.includes('7000元以内'));
  assert.equal(first.score, 91);
  assert.deepEqual(first.evidence.map(x => x.source), ['commerce', 'ads']);
  assert.deepEqual(first.dimensions.map(x => x.points), [20, 15, 8, 35, 13]);
  assert.ok(result.bySku.every(item => item.counts.core >= 3));
});

test('budget, explicit SKU specs, service intent and different merchandise can exclude a keyword', () => {
  const [laptop, , robot, tv] = analyze(DEMO).bySku;
  assert.ok(laptop.rows.excluded.some(row => row.keyword.startsWith('5000元以内') && row.reason.includes('价格')));
  assert.ok(laptop.rows.excluded.some(row => row.keyword.startsWith('16GB内存') && row.dimensions[3].status === 'conflict'));
  assert.ok(laptop.rows.excluded.some(row => row.keyword.includes('售后维修') && row.dimensions[4].status === 'conflict'));
  assert.ok(robot.rows.excluded.some(row => row.keyword.startsWith('不要自动集尘') && row.dimensions[3].status === 'conflict'));
  assert.ok(tv.rows.excluded.some(row => row.keyword.includes('电视盒子') && row.reason.includes('品类不符')));
  assert.ok(tv.rows.core.some(row => row.keyword.includes('5000元内')));
  assert.ok(tv.rows.core.some(row => row.keyword.includes('V65 65寸')));
});

test('unknown specs, missing prices, and unqualified category words cannot enter the core list', () => {
  const [laptop] = analyze(DEMO).bySku;
  assert.ok(laptop.rows.review.some(row => row.keyword.includes('120Hz轻薄')));
  assert.ok(laptop.rows.review.some(row => row.keyword === '笔记本电脑'));
  const result = analyze({ ...DEMO, sku: [{ ...DEMO.sku[0], price: null }] });
  assert.ok(result.bySku[0].rows.review.some(row => row.keyword.includes('7000元以内') && row.dimensions[1].status === 'review'));
});

test('model matching preserves Pro suffix, and near prices or constraints are distinct candidates', () => {
  const make = (keyword: string): Evidence => ({ ...DEMO.commerce[0], keyword });
  const sku: Sku[] = [
    { ...DEMO.sku[0], id: 'X10', aliases: ['X10'] },
    { ...DEMO.sku[0], id: 'X10-Pro', aliases: ['X10 Pro'] },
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
  conflict[4] = '8999';
  rows.push(conflict);
  const sheet = { name: 'SKU', rows };
  const result = convert(sheet, 0, autoMap(rows[0], 'sku'), 'sku', '产品.xlsx');
  assert.equal(result.duplicates, 1);
  assert.equal(result.skipped, 2);
  assert.equal(result.records.length, 3);
  assert.equal((result.records[0] as Sku).features[0], '32GB 内存');
});

test('CSV preserves quoted commas and plain-text SKU IDs, while malformed quoting is rejected', async () => {
  const sheets = await readSheets(new File(['\uFEFFSKU ID,商品名称,价格\n000042,"轻薄本,含套装","6,299"\n'], 'SKU.csv'));
  const sheet = sheets[0];
  const [sku] = convert(sheet, 0, autoMap(sheet.rows[0], 'sku'), 'sku', 'SKU.csv').records as Sku[];
  assert.deepEqual([sku.id, sku.title, sku.price], ['000042', '轻薄本,含套装', 6299]);
  await assert.rejects(readSheets(new File(['搜索词\n"未闭合'], '热搜.csv')), /引号/);
});

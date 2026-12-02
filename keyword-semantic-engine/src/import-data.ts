import Papa from 'papaparse';
import { fold } from './normalize.ts';
import { splitSkuField } from './sku-lookup.ts';
import type { Evidence, Sku, Slot } from './types.ts';

export type Sheet = { name: string; rows: string[][] };
export type Field = { key: string; label: string; aliases: string[]; required?: boolean };
export type Selection = Record<string, number>;
const keyword = { key: 'keyword', label: '关键词', required: true,
  aliases: ['搜索词', '热搜词', '关键词', '关键字', '推广关键词', '投放关键词', '用户搜索词', '词条'] };
const category = { key: 'category', label: '品类', aliases: ['品类', '类目', '商品类目', '叶子类目', '三级类目', '二级类目', '类目名称'] };
const period = { key: 'period', label: '时间或周期', aliases: ['日期', '统计日期', '统计周期', '时间', '数据日期', '日期范围', '统计时间'] };
const scope = { key: 'scope', label: '计划或单元', aliases: ['计划名称', '计划', '推广计划', '单元', '单元名称', '推广单元'] };
export const FIELDS: Record<Slot, Field[]> = {
  commerce: [keyword, category, period, { key: 'signal', label: '热度或名次', aliases: ['搜索热度', '热度', '排名', '搜索排名', '搜索指数', '搜索人气', '名次'] }],
  ads: [{ ...keyword, aliases: ['关键词', '关键字', '推广关键词', '投放关键词', '搜索词', '用户搜索词'] }, category, period, scope,
    { key: 'clicks', label: '点击量', aliases: ['点击量', '点击数', '点击次数', '总点击量'] },
    { key: 'orders', label: '订单字段', aliases: ['完成订单量', '完成订单数', '成交订单量', '成交订单数', '总订单量', '订单量', '订单数', '成交订单'] }],
  sku: [
    { key: 'id', label: 'SKU ID', aliases: ['skuid', 'sku', '商品编号', 'sku编号', '商品id', 'sku编码', 'sku号', '货号'], required: true },
    { key: 'title', label: '商品名称', aliases: ['商品名称', 'sku名称', '商品标题', '商品名', '标题', '产品名称', '商品全称'], required: true },
    category,
    { key: 'brand', label: '品牌', aliases: ['品牌', '品牌名', '品牌名称'] },
    { key: 'price', label: '可售价格（元）', aliases: ['可售价格', '当前价格', '到手价', '价格', '售价', '京东价', '活动价', 'sku价格'] },
    { key: 'features', label: '配置与卖点', aliases: ['配置与卖点', '规格', '配置', '产品配置', '商品规格', '核心卖点', '卖点', '配置卖点', '商品参数'] },
    { key: 'scenes', label: '适用场景', aliases: ['适用场景', '消费场景', '使用场景', '场景', '适用人群', '用途'] },
    { key: 'aliases', label: '型号与同义名', aliases: ['型号与同义名', '同义名', '商品型号', '型号', '别名', '型号别名', 'sku型号'] },
  ],
};
export const MAX_ROWS = 20_000;
export const MAX_SKUS = 200;

const headerKey = (value: string) => fold(value).replace(/[()（）_%\-\uFEFF]/g, '').replace(/元$/, '');
const isTotal = (value: string) => /^(合计|汇总|小计|总计|全部|--|-|—|null|n\/a)$/i.test(value.trim());

function cellString(value: unknown): string {
  if (value instanceof Date) return Number.isNaN(value.valueOf()) ? '' : value.toISOString().slice(0, 10);
  return value === null || value === undefined ? '' : String(value);
}

export async function readSheets(file: File): Promise<Sheet[]> {
  if (file.size > 10 * 1024 * 1024) throw new Error('单个文件须小于 10 MB。');
  if (/\.xlsx$/i.test(file.name)) {
    const xlsx = await import('read-excel-file');
    const names = await xlsx.readSheetNames(file);
    if (names.length === 0) throw new Error('工作簿没有工作表。');
    const sheets: Sheet[] = [];
    for (const name of names.slice(0, 12)) {
      const data = await xlsx.default(file, { sheet: name });
      if (data.length > MAX_ROWS + 30) {
        if (names.length === 1) throw new Error('单张工作表最多支持 20,000 行数据，请分批导入。');
        continue;
      }
      sheets.push({ name, rows: data.map(row => row.map(cellString)) });
    }
    if (sheets.length === 0) throw new Error('工作簿没有可读取且未超出行数上限的工作表。');
    return sheets;
  }
  if (!/\.(csv|tsv)$/i.test(file.name)) throw new Error('请选择 XLSX、CSV 或 TSV 文件。旧版 XLS 请另存为 XLSX。');
  const bytes = await file.arrayBuffer();
  const prefix = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  let text: string;
  if (prefix[0] === 255 && prefix[1] === 254) text = new TextDecoder('utf-16le').decode(bytes);
  else if (prefix[0] === 254 && prefix[1] === 255) text = new TextDecoder('utf-16be').decode(bytes);
  else {
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { text = new TextDecoder('gb18030', { fatal: true }).decode(bytes); }
  }
  const parsed = Papa.parse<string[]>(text, { delimiter: /\.tsv$/i.test(file.name) ? '\t' : undefined });
  if (parsed.errors.some(issue => issue.type === 'Quotes')) throw new Error('文件引号不完整，请检查 CSV 格式后再导入。');
  if (parsed.data.length > MAX_ROWS + 30) throw new Error('单张表最多支持 20,000 行数据，请分批导入。');
  return [{ name: '文件', rows: parsed.data }];
}

export function autoMap(headers: string[], slot: Slot): Selection {
  const normalized = headers.map(headerKey);
  return Object.fromEntries(FIELDS[slot].map(field => [field.key,
    field.aliases.map(headerKey).map(alias => normalized.indexOf(alias)).find(index => index >= 0) ?? -1]));
}

export function headerRow(sheet: Sheet, slot: Slot): number {
  let bestIndex = 0;
  let best = 0;
  sheet.rows.slice(0, 30).forEach((row, index) => {
    const mapped = autoMap(row, slot);
    const strength = FIELDS[slot].reduce((n, field) => n + (mapped[field.key] >= 0 ? field.required ? 8 : 1 : 0), 0);
    if (strength > best) { best = strength; bestIndex = index; }
  });
  return bestIndex;
}

export function bestSheet(sheets: Sheet[], slot: Slot): number {
  let best = -1;
  let winner = 0;
  sheets.forEach((sheet, index) => {
    const row = headerRow(sheet, slot);
    const mapped = autoMap(sheet.rows[row] ?? [], slot);
    const score = FIELDS[slot].reduce((n, field) => n + (mapped[field.key] >= 0 ? field.required ? 8 : 1 : 0), 0);
    if (score > best) { winner = index; best = score; }
  });
  return winner;
}


function number(value: string): number | null {
  const cleaned = fold(value).replace(/^[¥$]/, '').replace(/,/g, '').replace(/元$/, '');
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(万)?$/);
  const result = match ? Number(match[1]) * (match[2] ? 10000 : 1) : Number.NaN;
  return Number.isFinite(result) && result >= 0 ? result : null;
}

export type ImportResult = { records: (Sku | Evidence)[]; skipped: number; duplicates: number; issues: string[]; blocked: string[] };

export function convert(sheet: Sheet, header: number, selection: Selection, slot: Slot, file: string): ImportResult {
  const result: ImportResult = { records: [], skipped: 0, duplicates: 0, issues: [], blocked: [] };
  const headers = sheet.rows[header] ?? [];
  const required = FIELDS[slot].filter(field => field.required);
  for (const field of required) if (selection[field.key] < 0 || !headers[selection[field.key]]) {
    result.blocked.push('请选择「' + field.label + '」所在列');
  }
  const chosen = Object.values(selection).filter(index => index >= 0);
  if (new Set(chosen).size !== chosen.length) result.blocked.push('一列只能映射到一个字段。');
  if (result.blocked.length) return result;
  const records = new Map<string, Sku | Evidence>();
  const conflicts = new Set<string>();
  const observed = new Set<string>();
  function issue(row: number, explanation: string) {
    result.skipped += 1;
    if (result.issues.length < 8) result.issues.push('第 ' + row + ' 行 · ' + explanation);
  }

  sheet.rows.slice(header + 1).forEach((row, index) => {
    const rowNo = header + index + 2;
    if (!row.some(value => value.trim())) return;
    const get = (key: string) => (row[selection[key]] ?? '').trim();
    if (slot === 'sku') {
      const id = get('id'), title = get('title');
      if (isTotal(id)) return;
      if (!id || !title) { issue(rowNo, '缺少 SKU ID 或商品名称'); return; }
      if (/^\d{16,}$/.test(id) && Number(id) > Number.MAX_SAFE_INTEGER && /0{2,}$/.test(id)) {
        if (result.issues.length < 8) result.issues.push('第 ' + rowNo + ' 行 · 长 SKU 编码请核对 Excel 是否按文本保存');
      }
      const item: Sku = {
        id, title, category: get('category'), brand: get('brand'), price: number(get('price')),
        features: splitSkuField(get('features')), scenes: splitSkuField(get('scenes')), aliases: splitSkuField(get('aliases')),
      };
      if (get('price') && item.price === null && result.issues.length < 8) result.issues.push('第 ' + rowNo + ' 行 · 未识别价格，保留为空');
      if (conflicts.has(id)) { issue(rowNo, 'SKU ID 已存在冲突，整组忽略'); return; }
      const previous = records.get(id);
      if (previous) {
        if (JSON.stringify(previous) === JSON.stringify(item)) result.duplicates += 1;
        else { records.delete(id); conflicts.add(id); issue(rowNo, '同一 SKU ID 的商品字段不一致，两条记录均忽略'); result.skipped += 1; }
        return;
      }
      records.set(id, item);
      return;
    }

    const text = get('keyword');
    if (isTotal(text)) return;
    if (!text) { issue(rowNo, '缺少关键词'); return; }
    if (text.length > 160) { issue(rowNo, '关键词超过 160 字符'); return; }
    const item: Evidence = { source: slot, keyword: text, category: get('category'), period: get('period'),
      scope: get('scope'), signal: get('signal'), clicks: number(get('clicks')), orders: number(get('orders')),
      orderLabel: headers[selection.orders] || '', file, sheet: sheet.name, row: rowNo };
    const fingerprint = JSON.stringify([fold(text), item.category, item.period, item.scope, item.signal, item.clicks, item.orders]);
    if (observed.has(fingerprint)) { result.duplicates += 1; return; }
    observed.add(fingerprint);
    records.set(String(rowNo), item);
  });

  result.records = [...records.values()];
  if (slot === 'sku' && records.size > MAX_SKUS) result.blocked.push('一次最多匹配 200 个 SKU，请拆分 SKU 清单。');
  if (slot !== 'sku' && records.size > MAX_ROWS) result.blocked.push('每个来源最多导入 20,000 条有效记录。');
  if (!records.size) result.blocked.push('没有可导入的有效记录，请检查表头和列映射。');
  return result;
}

export function saveCsv(filename: string, rows: (string | number | null)[][]) {
  const text = '\uFEFF' + Papa.unparse(rows, { escapeFormulae: /^[\s\uFEFF]*[=+\-@]|^[\r\t\n]/ });
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

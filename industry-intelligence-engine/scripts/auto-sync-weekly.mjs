import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  getGeminiConfig,
  makeGeminiDraftRequest,
  parseGeminiDraft,
  validateDraftInput,
} from '../server/gemini-weekly-draft.mjs';
import { validateWeeklyReview } from '../src/weekly-review.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = path.join(ROOT, 'data', 'weekly-review.json');

export const PUBLIC_FEEDS = [
  { publisher: 'IT之家', url: 'https://www.ithome.com/rss/' },
  { publisher: '36氪', url: 'https://36kr.com/feed' },
  { publisher: '少数派', url: 'https://sspai.com/feed' },
  { publisher: 'NVIDIA 官方博客', url: 'https://blogs.nvidia.com/feed/' },
];

const TOPIC_PATTERNS = [
  /华硕|asus|proart|rog|创16|天选|无畏|灵耀/i,
  /ai\s*pc|端侧\s*ai|本地大模型|统一内存|rtx|blackwell|nvidia|英伟达|ollama|deepseek|qwen|comfyui/i,
  /笔记本|创作本|工作站|oled|显卡|处理器|芯片/i,
  /京东|天猫|抖音电商|小红书|3c|数码|家电|国补|以旧换新|双11|618|大促/i,
];

function stripXml(text) {
  return String(text ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function readTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? stripXml(match[1]) : '';
}

function readAtomLink(block) {
  const match = block.match(/<link[^>]+href=["'](https:\/\/[^"']+)["'][^>]*>/i);
  return match ? match[1].trim() : '';
}

function toIsoDate(raw) {
  if (!raw) return '';
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toISOString().slice(0, 10);
}

export function parseFeedItems(xml, publisher) {
  const entries = [
    ...String(xml ?? '').matchAll(/<item\b[\s\S]*?<\/item>/gi),
    ...String(xml ?? '').matchAll(/<entry\b[\s\S]*?<\/entry>/gi),
  ];
  const parsed = [];
  for (const match of entries) {
    const block = match[0];
    const title = readTag(block, 'title');
    const url = readTag(block, 'link') || readAtomLink(block);
    const publishedAt = toIsoDate(readTag(block, 'pubDate') || readTag(block, 'published') || readTag(block, 'updated'));
    const excerpt = (readTag(block, 'description') || readTag(block, 'summary') || readTag(block, 'content')).slice(0, 260);
    if (!title || !url || !publishedAt) continue;
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:') continue;
      parsed.push({
        publisher,
        title: title.slice(0, 120),
        publishedAt,
        url: u.href,
        excerpt: excerpt || title,
      });
    } catch { /* skip malformed url */ }
  }
  return parsed;
}

export function selectRelevantSources(items, reviewedAt, lookbackDays = 10, limit = 6) {
  const endMs = Date.parse(reviewedAt + 'T23:59:59Z');
  const startMs = endMs - lookbackDays * 86400000;
  const seenUrls = new Set();
  const scored = [];
  for (const item of items) {
    if (seenUrls.has(item.url)) continue;
    const itemMs = Date.parse(item.publishedAt + 'T12:00:00Z');
    if (!Number.isFinite(itemMs) || itemMs > endMs || itemMs < startMs) continue;
    const text = `${item.title} ${item.excerpt}`;
    const relevance = TOPIC_PATTERNS.reduce((sum, re) => sum + (re.test(text) ? 1 : 0), 0);
    if (relevance === 0) continue;
    seenUrls.add(item.url);
    scored.push({ item, relevance, itemMs });
  }
  scored.sort((a, b) => b.relevance - a.relevance || b.itemMs - a.itemMs);
  return scored.slice(0, limit).map(entry => entry.item);
}

async function fetchFeed(feed) {
  try {
    const response = await fetch(feed.url, {
      headers: { 'user-agent': 'AI-Business-Intelligence-Lab/1.0 (+https://github.com/ROYLZY)' },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return [];
    const xml = await response.text();
    return parseFeedItems(xml, feed.publisher);
  } catch {
    return [];
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const config = getGeminiConfig(process.env);
  if (!config) {
    console.log('未配置 GEMINI_API_KEY（可在 GitHub Repository Secrets 中配置），本次跳过自动生成并保留现有快照。');
    process.exit(0);
  }

  const now = new Date();
  const reviewedAt = now.toISOString().slice(0, 10);
  const windowStart = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const windowEnd = reviewedAt;

  const batches = await Promise.all(PUBLIC_FEEDS.map(fetchFeed));
  const rawItems = batches.flat();
  const sources = selectRelevantSources(rawItems, reviewedAt, 10, 6);
  console.log(`公开 RSS 拉取完成：共 ${rawItems.length} 条，命中 3C/AI 商业主题 ${sources.length} 条。`);

  if (!sources.length) {
    console.log('本期窗口内暂无命中主题的新公开线索，保持现有 data/weekly-review.json 不变。');
    process.exit(0);
  }

  const draftInput = validateDraftInput({ reviewedAt, windowStart, windowEnd, sources });
  const { url, headers, body } = makeGeminiDraftRequest(draftInput, config);
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(30000),
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`Gemini 自动起草失败（HTTP ${response.status}）`);
  }

  const result = parseGeminiDraft(await response.json(), draftInput, config.model);
  if (!result.review.items.length) {
    console.log('Gemini 未产出通过来源白名单校验的条目，保留现有快照不变。');
    process.exit(0);
  }
  validateWeeklyReview(result.review);

  const output = JSON.stringify(result.review, null, 2) + '\n';
  if (dryRun) {
    console.log(`[dry-run] 校验通过：${result.review.items.length} 条研判，拦截 ${result.rejectedCount} 项。`);
    process.exit(0);
  }

  await writeFile(OUTPUT_PATH, output, 'utf8');
  console.log(`已自动更新 data/weekly-review.json（${result.review.items.length} 条，模型 ${result.model}，护栏拦截 ${result.rejectedCount} 项）。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(err => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

const isText = value => typeof value === 'string' && value.trim().length > 0;
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const terms = ['scope', 'title', 'period', 'change', 'driver', 'action', 'limitation'];

function isSource(source, reviewedAt) {
  if (!source || !isText(source.publisher) || !isText(source.title)
    || !isDate(source.publishedAt) || source.publishedAt > reviewedAt || !isText(source.url)) return false;
  try {
    const { protocol, username, password } = new URL(source.url);
    return protocol === 'https:' && !username && !password;
  } catch {
    return false;
  }
}

export function validateWeeklyReview(review) {
  if (review?.version !== 1 || !isDate(review.reviewedAt) || !isDate(review.windowStart)
    || !isDate(review.windowEnd) || review.windowStart > review.windowEnd
    || review.windowEnd > review.reviewedAt || !isText(review.coverage) || !Array.isArray(review.items)) {
    throw new Error('周度研判的版本、核验日期、观察窗口或覆盖说明有误。');
  }

  for (const item of review.items) {
    if (!item || !terms.every(key => isText(item[key])) || !Array.isArray(item.sources) || !item.sources.length
      || !item.sources.every(source => isSource(source, review.reviewedAt))) {
      throw new Error('周度研判条目须包括事实、驱动、行动、适用边界及有效来源。');
    }
  }
  return review;
}

const html = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function card(item, windowStart, windowEnd) {
  const inWindow = item.sources.some(source => source.publishedAt >= windowStart && source.publishedAt <= windowEnd);
  const label = inWindow ? '本期发布'
    : item.sources.some(source => source.publishedAt > windowEnd) ? '窗口后补充' : '前期背景';
  return `<article class="weekly-item">
    <div class="weekly-meta"><span>${html(item.scope)}</span><span>${label}</span></div>
    <h3>${html(item.title)}</h3>
    <p class="weekly-period">证据所属期 · ${html(item.period)}</p>
    <dl>
      <dt>观察变化</dt><dd>${html(item.change)}</dd>
      <dt>可能驱动</dt><dd>${html(item.driver)}</dd>
      <dt>下一步验证</dt><dd>${html(item.action)}</dd>
    </dl>
    <p class="weekly-limitation">${html(item.limitation)}</p>
    <ul>${item.sources.map(source => `<li><a href="${html(new URL(source.url).href)}" target="_blank" rel="noopener noreferrer" title="${html(source.title)}">${html(source.publisher)} · ${source.publishedAt}</a></li>`).join('')}</ul>
  </article>`;
}

export function renderWeeklyReview(section, dateLink, review, draftMeta = null) {
  const valid = validateWeeklyReview(review);
  const prefix = draftMeta ? `AI 初稿预览（${draftMeta.model} · 未发布） · ` : '';
  section.querySelector('#weekly-window').textContent =
    prefix + '核验于 ' + valid.reviewedAt + ' · 查阅窗口 ' + valid.windowStart + ' 至 ' + valid.windowEnd;
  dateLink.textContent = (draftMeta ? 'AI 初稿预览 · ' : '公开核验于 ') + valid.reviewedAt;
  section.querySelector('#weekly-coverage').textContent = valid.coverage;
  section.querySelector('#weekly-items').innerHTML = valid.items.map(item => card(item, valid.windowStart, valid.windowEnd)).join('');
  section.classList.toggle('is-draft', Boolean(draftMeta));
  return valid;
}

export async function loadWeeklyReview(section, dateLink) {
  const coverage = section.querySelector('#weekly-coverage');
  try {
    const response = await fetch(new URL('../data/weekly-review.json', import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw new Error('Weekly review not available');
    return renderWeeklyReview(section, dateLink, await response.json());
  } catch {
    coverage.textContent = '暂时无法读取周度公开研判。可刷新页面重试。';
    return null;
  }
}

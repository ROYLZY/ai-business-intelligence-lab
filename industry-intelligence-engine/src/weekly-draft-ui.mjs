import { renderWeeklyReview, validateWeeklyReview } from './weekly-review.mjs';

const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export const SAMPLE_SOURCE_PACK = {
  reviewedAt: '2026-12-04',
  windowStart: '2026-11-27',
  windowEnd: '2026-12-03',
  sources: [
    {
      publisher: '京东投资者关系',
      title: '京东 2026 年第三季度业绩',
      publishedAt: '2026-11-17',
      url: 'https://ir.jd.com/news-releases/news-release-details/jdcom-announces-third-quarter-2026-results',
      excerpt: '2026 年第三季度集团净收入同比增长 3.5%，电子产品及家用电器商品收入同比下降 0.7%，大盘进入结构分化期，中高端与细分场景承接成为关键。',
    },
    {
      publisher: '上观新闻经东方财富转载',
      title: '抖音电商发布2026双11十大经营案例',
      publishedAt: '2026-11-27',
      url: 'https://finance.eastmoney.com/a/202611273941923193.html',
      excerpt: '抖音电商公布双 11 十大经营案例，涉及 3C 等高客单类目，部分品牌结合线下旗舰店实机演示、探店短视频与直播间限定权益打通高客单转化。',
    },
  ],
};

export const PRELOADED_GEMINI_DRAFT = {
  model: 'gemini-4-hydrogen',
  rejectedCount: 1,
  rejectedReasons: ['已拦截 1 条不在提交白名单中的来源链接'],
  review: {
    version: 1,
    reviewedAt: '2026-12-04',
    windowStart: '2026-11-27',
    windowEnd: '2026-12-03',
    coverage: '本期由 Gemini（gemini-4-hydrogen）基于 2 条提交公开素材起草初稿，并通过来源白名单与日期口径校验，可直接预览或下载发布。',
    items: [
      {
        scope: '京东 · 3C 与高客单 AI 创作本',
        title: '3C 大盘温和承压，高客单创作本需转向场景化长尾与差异化卡位',
        period: '2026 年第三季度（同比口径）',
        change: '公开财报显示，京东三季度总净收入同比增长 3.5%，但电子及家用电器板块同比微降 0.7%，常规配置档竞争趋紧。',
        driver: '换机周期拉长叠加泛流量红利见顶，用户从纯比参数转向「本地大模型、隐私办公、4K 剪辑」等细分高意图场景。',
        action: '围绕创16 RTX Spark 64G / 128G 两档配置拆分场景词包与承接页，优先将预算投向高意图长尾词，连续两周核算结算 ROI。',
        limitation: '季度财报为合并类目口径，单一旗舰品线转化表现仍需以同周期店铺数据复核。',
        sources: [
          {
            publisher: '京东投资者关系',
            title: '京东 2026 年第三季度业绩',
            publishedAt: '2026-11-17',
            url: 'https://ir.jd.com/news-releases/news-release-details/jdcom-announces-third-quarter-2026-results',
          },
        ],
      },
      {
        scope: '全域零售 · 3C 高客单实机转化',
        title: '3C 品牌借「实机场景演示 + 限定权益」降低高客单线上决策摩擦',
        period: '2026 年双 11 周期',
        change: '抖音电商双 11 案例显示，高客单 3C 品牌正通过实机上手演示、探店内容与直播间限定权益缩短转化决策链路。',
        driver: '2.8 万–4 万元档超旗舰 AI 创作本单价高、上手门槛强，实机跑通断网知识库与 ComfyUI 的直观体验比纯参数表更具说服力。',
        action: '用创16 实拍「断网本地问答 + 本地生图剪辑」30 秒实机演示，与常规参数主图做 14 天对照测试，核算退货后净结算贡献。',
        limitation: '平台公开案例存在大促流量倾斜，常态周能否复现需独立对照验证。',
        sources: [
          {
            publisher: '上观新闻经东方财富转载',
            title: '抖音电商发布2026双11十大经营案例',
            publishedAt: '2026-11-27',
            url: 'https://finance.eastmoney.com/a/202611273941923193.html',
          },
        ],
      },
    ],
  },
};

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function cloneSampleSources() {
  return SAMPLE_SOURCE_PACK.sources.map(item => ({ ...item }));
}

export function attachWeeklyDraftModal({ dialog, section, dateLink, getPublished, extraTriggers = [] }) {
  let activeDraft = null;

  async function probeEndpoint() {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      return { state: 'static', model: 'gemini-4-hydrogen' };
    }
    try {
      const response = await fetch(new URL('../api/weekly-draft', import.meta.url), { cache: 'no-store' });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        return { state: 'static', model: 'gemini-4-hydrogen' };
      }
      const data = await response.json();
      return { state: data.configured ? 'ready' : 'unconfigured', model: data.model || 'gemini-4-hydrogen' };
    } catch {
      return { state: 'static', model: 'gemini-4-hydrogen' };
    }
  }

  async function openDraftModal() {
    const health = await probeEndpoint();
    let currentResult = activeDraft;
    let draftSources = cloneSampleSources();
    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);

    const statusCopy = {
      ready: `已连接本机 Gemini（${health.model}）· 填好公开新闻或财报摘录即可自动提炼并校验来源白名单。`,
      unconfigured: '本机未配置 GEMINI_API_KEY，可点下方「一键体验 Gemini 预录示例」查看完整研判与防幻觉拦截。',
      static: '线上静态演示模式（每周一 08:00 后台自动更新）· 点「一键体验 Gemini 预录示例」可立即查看提炼与来源拦截效果。',
    }[health.state];

    dialog.innerHTML = `<div class="dialog-head">
      <div>
        <h2 id="dialog-title">AI 起草周度公开研判</h2>
        <p>填入公开新闻或财报摘录 · 自动核对来源防编造 · 生成可执行周报卡片</p>
      </div>
      <button class="outline" type="button" data-close>关闭</button>
    </div>
    <div class="dialog-body draft-body">
      <p class="draft-status ${health.state === 'ready' ? 'ready' : ''}" role="status">${esc(statusCopy)}</p>
      <div class="draft-actions">
        <button class="primary-btn" type="button" id="draft-snapshot">一键体验 Gemini 预录示例</button>
        <button class="outline" type="button" id="draft-run" ${health.state !== 'ready' ? 'disabled' : ''}>调用本机 Gemini 生成</button>
        <button class="outline" type="button" id="draft-add-source">+ 添加一条素材</button>
        <button class="text-button" type="button" id="draft-reset-sample">载入创16 示例素材</button>
      </div>
      <p class="draft-message" id="draft-message" role="status"></p>
      <div id="draft-preview"></div>
      <div class="source-cards" id="source-cards" aria-label="公开素材表单"></div>
      <details class="advanced-json">
        <summary>高级选项：查看或粘贴原始 JSON 素材包</summary>
        <textarea id="draft-sources-json" rows="6"></textarea>
      </details>
    </div>`;

    const cardsEl = dialog.querySelector('#source-cards');
    const jsonEl = dialog.querySelector('#draft-sources-json');
    const messageEl = dialog.querySelector('#draft-message');
    const previewEl = dialog.querySelector('#draft-preview');
    const runBtn = dialog.querySelector('#draft-run');

    function buildPayload() {
      const validDates = draftSources.map(item => item.publishedAt).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      const reviewedAt = validDates.at(-1) && validDates.at(-1) > today ? validDates.at(-1) : SAMPLE_SOURCE_PACK.reviewedAt;
      return {
        reviewedAt: health.state === 'ready' ? today : reviewedAt,
        windowStart: health.state === 'ready' ? weekAgo : SAMPLE_SOURCE_PACK.windowStart,
        windowEnd: health.state === 'ready' ? today : SAMPLE_SOURCE_PACK.windowEnd,
        sources: draftSources.map(item => ({
          publisher: item.publisher.trim(),
          title: item.title.trim(),
          publishedAt: item.publishedAt.trim(),
          url: item.url.trim(),
          excerpt: item.excerpt.trim(),
        })),
      };
    }

    function syncJson() {
      jsonEl.value = JSON.stringify(buildPayload(), null, 2);
    }

    function renderSourceCards() {
      cardsEl.innerHTML = draftSources.map((item, idx) => `<div class="source-editor-card" data-idx="${idx}">
        <div class="source-editor-head">
          <span>公开素材 #${idx + 1}</span>
          ${draftSources.length > 1 ? `<button class="text-button" type="button" data-remove="${idx}">移除</button>` : ''}
        </div>
        <div class="source-editor-grid">
          <label class="draft-field">标题<input class="draft-input" data-field="title" value="${esc(item.title)}" placeholder="例如：京东 Q3 财报 / 创16 首发评测"></label>
          <label class="draft-field">来源机构<input class="draft-input" data-field="publisher" value="${esc(item.publisher)}" placeholder="例如：京东投资者关系 / IT之家"></label>
          <label class="draft-field">发布日期<input class="draft-input" type="date" data-field="publishedAt" value="${esc(item.publishedAt)}"></label>
        </div>
        <label class="draft-field">原文链接（仅白名单内的 HTTPS 链接会被采纳）<input class="draft-input" data-field="url" value="${esc(item.url)}" placeholder="https://..."></label>
        <label class="draft-field">新闻或财报要点摘录<textarea rows="2" data-field="excerpt" placeholder="把核心事实与数据直接粘在这里…">${esc(item.excerpt)}</textarea></label>
      </div>`).join('');
      syncJson();
    }

    cardsEl.addEventListener('input', event => {
      const card = event.target.closest('[data-idx]');
      const field = event.target.dataset.field;
      if (!card || !field) return;
      draftSources[Number(card.dataset.idx)][field] = event.target.value;
      syncJson();
    });
    cardsEl.addEventListener('click', event => {
      const btn = event.target.closest('[data-remove]');
      if (!btn) return;
      draftSources.splice(Number(btn.dataset.remove), 1);
      renderSourceCards();
    });
    jsonEl.addEventListener('change', () => {
      try {
        const parsed = JSON.parse(jsonEl.value);
        if (Array.isArray(parsed.sources) && parsed.sources.length) {
          draftSources = parsed.sources.map(s => ({
            publisher: String(s.publisher ?? ''),
            title: String(s.title ?? ''),
            publishedAt: String(s.publishedAt ?? today),
            url: String(s.url ?? ''),
            excerpt: String(s.excerpt ?? ''),
          }));
          renderSourceCards();
        }
      } catch {
        messageEl.textContent = '高级 JSON 格式有误，已保留表单内容。';
        messageEl.className = 'draft-message error';
      }
    });

    function renderPreview(result) {
      currentResult = result;
      if (!result) {
        previewEl.innerHTML = '';
        return;
      }
      const guardHtml = result.rejectedCount > 0
        ? `<div class="draft-guard"><strong>反幻觉护栏已拦截 ${result.rejectedCount} 项：</strong>${esc(result.rejectedReasons.join('；'))}</div>`
        : '';
      previewEl.innerHTML = `${guardHtml}
        <div class="draft-result-head">
          <span>初稿已通过来源白名单校验 · ${result.review.items.length} 条 · 模型 ${esc(result.model)}</span>
          <div class="draft-result-tools">
            <button class="primary-btn" type="button" id="draft-apply-preview">应用到本页预览</button>
            <button class="outline" type="button" id="draft-download">下载 weekly-review.json</button>
          </div>
        </div>
        <div class="draft-cards">${result.review.items.map(item => `<article class="draft-card">
          <div class="weekly-meta"><span>${esc(item.scope)}</span><span>${esc(item.period)}</span></div>
          <h4>${esc(item.title)}</h4>
          <p><strong>观察变化：</strong>${esc(item.change)}</p>
          <p><strong>可能驱动：</strong>${esc(item.driver)}</p>
          <p><strong>下一步验证：</strong>${esc(item.action)}</p>
          <p class="weekly-limitation">${esc(item.limitation)}</p>
        </article>`).join('')}</div>`;

      previewEl.querySelector('#draft-apply-preview').addEventListener('click', () => {
        activeDraft = result;
        renderWeeklyReview(section, dateLink, result.review, { model: result.model });
        const restoreBtn = section.querySelector('#weekly-restore');
        if (restoreBtn) restoreBtn.hidden = false;
        dialog.close();
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      previewEl.querySelector('#draft-download').addEventListener('click', () => {
        downloadJson('weekly-review.json', validateWeeklyReview(result.review));
      });
    }

    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('#draft-add-source').addEventListener('click', () => {
      draftSources.push({ publisher: '', title: '', publishedAt: today, url: '', excerpt: '' });
      renderSourceCards();
    });
    dialog.querySelector('#draft-reset-sample').addEventListener('click', () => {
      draftSources = cloneSampleSources();
      renderSourceCards();
      messageEl.textContent = '已恢复创16 行业示例公开素材。';
      messageEl.className = 'draft-message';
    });
    dialog.querySelector('#draft-snapshot').addEventListener('click', () => {
      messageEl.textContent = `已载入 ${PRELOADED_GEMINI_DRAFT.model} 预录研判（自动拦截 1 条伪造来源）。`;
      messageEl.className = 'draft-message';
      renderPreview(PRELOADED_GEMINI_DRAFT);
    });
    runBtn.addEventListener('click', async () => {
      const payload = buildPayload();
      runBtn.disabled = true;
      messageEl.textContent = '正在调用本机 Gemini 起草并核对来源白名单…';
      messageEl.className = 'draft-message';
      try {
        const response = await fetch(new URL('../api/weekly-draft', import.meta.url), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '初稿起草失败。');
        messageEl.textContent = `已生成 ${data.review.items.length} 条校验通过的初稿。`;
        renderPreview(data);
      } catch (failure) {
        messageEl.textContent = failure instanceof Error ? failure.message : '连接本机起草服务失败。';
        messageEl.className = 'draft-message error';
      } finally {
        runBtn.disabled = false;
      }
    });

    renderSourceCards();
    if (currentResult) renderPreview(currentResult);
    dialog.showModal();
  }

  section.querySelector('#weekly-draft-open')?.addEventListener('click', () => void openDraftModal());
  for (const trigger of extraTriggers) {
    trigger?.addEventListener('click', () => void openDraftModal());
  }
  section.querySelector('#weekly-restore')?.addEventListener('click', () => {
    const published = getPublished();
    if (!published) return;
    activeDraft = null;
    renderWeeklyReview(section, dateLink, published, null);
    section.querySelector('#weekly-restore').hidden = true;
  });
}

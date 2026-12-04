import { renderWeeklyReview, validateWeeklyReview } from './weekly-review.mjs';

const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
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
      excerpt: '2026 年第三季度集团净收入同比增长 3.5%，电子产品及家用电器商品收入同比下降 0.7%，日用百货与服务收入保持增长。',
    },
    {
      publisher: '上观新闻经东方财富转载',
      title: '抖音电商发布2026双11十大经营案例',
      publishedAt: '2026-11-27',
      url: 'https://finance.eastmoney.com/a/202611273941923193.html',
      excerpt: '抖音电商公布双 11 十大经营案例，涉及 3C 等类目，部分品牌结合线下旗舰店实机体验、探店短视频与直播间限定款衔接转化。',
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
    coverage: '本期由 Gemini（gemini-4-hydrogen）基于 2 条提交公开素材起草初稿，并通过来源白名单与日期口径校验，待人工复核后发布。',
    items: [
      {
        scope: '京东 · 3C 电商经营',
        title: '3C 家电大盘温和承压，货架经营需转向结构性价位与场景承接',
        period: '2026 年第三季度（同比口径）',
        change: '公开财报显示，京东三季度总净收入同比增长 3.5%，但电子及家用电器板块同比微降 0.7%，板块内部增速出现分化。',
        driver: '大盘存量换机周期叠加促销节奏前移，泛流量红利减弱，高客单与细分场景产品的转化效率差异拉大。',
        action: '按价格带与核心场景拆分品线流量、转化与缺货率，优先将预算向高意图长尾词与库存充足的中高端 SKU 倾斜，连续观察 2 周结算 ROI。',
        limitation: '季度财报为合并类目口径，具体到单一品牌和站内投放表现仍需以同周期店铺数据复核。',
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
        scope: '抖音 · 内容电商与全域零售',
        title: '3C 品牌借实机探店与限定供给打通线下体验与线上转化',
        period: '2026 年双 11 周期',
        change: '抖音电商披露的双 11 案例显示，部分 3C 品牌以门店实机演示、探店内容和直播限定款联动承接高客单决策。',
        driver: '高单价 3C 产品依赖真实上手感知，场景化内容叠加限定利益点可能降低线上决策摩擦，但也受大促流量倾斜影响。',
        action: '选取 1 款主力新品在非大促常态周对照「实机场景短视频 + 直播答疑」与常规图文，核算退货窗口结束后的净结算贡献。',
        limitation: '平台披露案例带有大促幸存者偏差，常态投放能否复现需独立 A/B 对照验证。',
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

export function attachWeeklyDraftModal({ dialog, section, dateLink, getPublished }) {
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
    let sourceText = JSON.stringify(SAMPLE_SOURCE_PACK, null, 2);

    const statusCopy = {
      ready: `已连接本机 Gemini（${health.model}），提交公开素材即可生成带来源校验的研判初稿。`,
      unconfigured: '本机未配置 GEMINI_API_KEY（见 .env.example），可先载入 Gemini 预录起草示例。',
      static: '线上静态演示无后端密钥，可载入 Gemini 预录起草示例体验完整审核与校验流程。',
    }[health.state];

    dialog.innerHTML = `<div class="dialog-head">
      <div>
        <h2 id="dialog-title">AI 起草周度公开研判</h2>
        <p>Gemini 结构化提炼 · 来源白名单反幻觉校验 · 人工复核后发布</p>
      </div>
      <button class="text-button" type="button" data-close>关闭</button>
    </div>
    <div class="dialog-body draft-body">
      <p class="draft-status ${health.state === 'ready' ? 'ready' : ''}" role="status">${esc(statusCopy)}</p>
      <label class="draft-label">
        <span>本周公开素材（JSON，仅白名单内的 HTTPS 链接会被采纳）</span>
        <textarea id="draft-sources" rows="8">${esc(sourceText)}</textarea>
      </label>
      <div class="draft-actions">
        <button class="outline" type="button" id="draft-run" ${health.state !== 'ready' ? 'disabled' : ''}>调用 Gemini 起草初稿</button>
        <button class="outline" type="button" id="draft-snapshot">载入 Gemini 预录示例</button>
        <button class="text-button" type="button" id="draft-reset-sample">恢复示例素材</button>
      </div>
      <p class="draft-message" id="draft-message" role="status"></p>
      <div id="draft-preview"></div>
    </div>`;

    const textarea = dialog.querySelector('#draft-sources');
    const messageEl = dialog.querySelector('#draft-message');
    const previewEl = dialog.querySelector('#draft-preview');
    const runBtn = dialog.querySelector('#draft-run');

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
          <span>初稿已通过格式与来源校验 · ${result.review.items.length} 条 · 模型 ${esc(result.model)}</span>
          <div class="draft-result-tools">
            <button class="outline" type="button" id="draft-apply-preview">仅本页预览</button>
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
      });
      previewEl.querySelector('#draft-download').addEventListener('click', () => {
        downloadJson('weekly-review.json', validateWeeklyReview(result.review));
      });
    }

    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('#draft-reset-sample').addEventListener('click', () => {
      textarea.value = JSON.stringify(SAMPLE_SOURCE_PACK, null, 2);
      messageEl.textContent = '已恢复示例公开素材。';
      messageEl.className = 'draft-message';
    });
    dialog.querySelector('#draft-snapshot').addEventListener('click', () => {
      messageEl.textContent = `已载入 ${PRELOADED_GEMINI_DRAFT.model} 预录起草示例。`;
      messageEl.className = 'draft-message';
      renderPreview(PRELOADED_GEMINI_DRAFT);
    });
    runBtn.addEventListener('click', async () => {
      let payload;
      try {
        payload = JSON.parse(textarea.value);
      } catch {
        messageEl.textContent = '素材区不是合法 JSON，请检查括号与引号。';
        messageEl.className = 'draft-message error';
        return;
      }
      runBtn.disabled = true;
      messageEl.textContent = '正在调用本机 Gemini 起草并校验来源白名单…';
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

    if (currentResult) renderPreview(currentResult);
    dialog.showModal();
  }

  section.querySelector('#weekly-draft-open')?.addEventListener('click', () => void openDraftModal());
  section.querySelector('#weekly-restore')?.addEventListener('click', () => {
    const published = getPublished();
    if (!published) return;
    activeDraft = null;
    renderWeeklyReview(section, dateLink, published, null);
    section.querySelector('#weekly-restore').hidden = true;
  });
}

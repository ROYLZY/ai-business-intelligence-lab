# AI Business Intelligence Lab

Roy Liu 的商业智能与战略决策作品集，涵盖多品线营销推演、SKU 长尾词匹配和行业研判。

[打开作品集](https://roylzy.github.io/ai-business-intelligence-lab/)

| 项目 | 商业问题 | 体验与文档 |
| --- | --- | --- |
| 全域策略营销沙盘 | 多个产品线如何分配预算，并比较策略在基准和压力情景下的表现？ | [交互演示](https://roylzy.github.io/marketing-strategy-sandbox/) · [源码](https://github.com/ROYLZY/marketing-strategy-sandbox) · [方法](https://github.com/ROYLZY/marketing-strategy-sandbox/blob/main/docs/methodology.md) |
| 关键词五维语义决策引擎 | 商智和京准通词表中，哪些核心长尾词适合不同 SKU？ | [交互演示](https://roylzy.github.io/ai-business-intelligence-lab/demos/keyword-semantic-engine/) · [源码](keyword-semantic-engine/) · [方法](keyword-semantic-engine/docs/methodology.md) |
| AI 行业趋势洞察引擎 | 行业正在发生什么变化，可能的驱动是什么，企业应优先验证什么？ | [交互演示](https://roylzy.github.io/ai-business-intelligence-lab/industry-intelligence-engine/) · [源码](industry-intelligence-engine/) · [方法](industry-intelligence-engine/docs/methodology.md) |
| AI 竞争战略分析系统 | 自身与竞品处于什么态势，应正面竞争、差异化切入还是避开红海？ | [交互演示](https://roylzy.github.io/ai-business-intelligence-lab/demos/competitive-intelligence-engine/) · [源码](competitive-intelligence-engine/) · [方法](competitive-intelligence-engine/docs/methodology.md) |

演示默认加载合成数据。关键词引擎支持在浏览器内导入词表和 SKU 清单，并内置「AI 提议、规则裁决」的 Gemini 词典扩展（本机配置 `GEMINI_API_KEY` 实时调用，线上演示提供预录快照体验）。实际京准通 SKU 查询同样在本机运行，需单独配置账号与应用授权。

行业趋势引擎用合成数据演示评分和推演。「周度公开研判」展示随版本发布的公开资料快照，页面标注核验日期、证据所属期和来源。

## 更新演示

作品集沿用 GitHub Pages 的 `main` 根目录发布。关键词引擎源码在 `keyword-semantic-engine/`，Pages 成品在 `demos/keyword-semantic-engine/`。在仓库根目录运行以下命令后，一并提交源码和演示产物。

```sh
npm --prefix keyword-semantic-engine ci
npm --prefix keyword-semantic-engine test
npm --prefix keyword-semantic-engine run build
rsync -a --delete keyword-semantic-engine/dist/ demos/keyword-semantic-engine/
```

行业趋势引擎可直接从 `industry-intelligence-engine/` 提供静态网页。在该目录运行 `node --test` 及 `node scripts/check-weekly-review.mjs` 验证模型和公开证据文件。

## 许可

代码采用 [Apache-2.0](LICENSE)。各子项目目录内另附同一许可文本。

# AI Business Intelligence Lab

Roy Liu 的商业智能与战略决策作品集。两个营销增长项目分别用于比较多品线营销策略和筛选 SKU 的核心长尾关键词。

[打开作品集](https://roylzy.github.io/ai-business-intelligence-lab/)

| 项目 | 商业问题 | 体验与文档 |
| --- | --- | --- |
| 全域策略营销沙盘 | 多个产品线如何分配预算，并比较策略在基准和压力情景下的表现？ | [交互演示](https://roylzy.github.io/marketing-strategy-sandbox/) · [源码](https://github.com/ROYLZY/marketing-strategy-sandbox) · [方法](https://github.com/ROYLZY/marketing-strategy-sandbox/blob/main/docs/methodology.md) |
| 关键词五维语义决策引擎 | 商智和京准通词表中，哪些核心长尾词适合不同 SKU？ | [交互演示](https://roylzy.github.io/ai-business-intelligence-lab/demos/keyword-semantic-engine/) · [源码](keyword-semantic-engine/) · [方法](keyword-semantic-engine/docs/methodology.md) |

演示默认加载合成数据。关键词引擎支持在浏览器内导入词表和 SKU 清单。实际京准通 SKU 查询需在本机运行，并单独配置账号与应用授权。

## 更新演示

作品集沿用 GitHub Pages 的 `main` 根目录发布。关键词引擎源码在 `keyword-semantic-engine/`，Pages 成品在 `demos/keyword-semantic-engine/`。在仓库根目录运行以下命令后，一并提交源码和演示产物。

```sh
npm --prefix keyword-semantic-engine ci
npm --prefix keyword-semantic-engine test
npm --prefix keyword-semantic-engine run build
rsync -a --delete keyword-semantic-engine/dist/ demos/keyword-semantic-engine/
```

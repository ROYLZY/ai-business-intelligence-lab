# 关键词五维语义决策引擎

AI Business Intelligence Lab 的 SKU 搜索词匹配工具。输入「商智热搜词」「京准通关键词」「SKU 商品清单」，按 SKU 生成可解释的核心长尾词包。

[在线交互演示](https://roylzy.github.io/ai-business-intelligence-lab/demos/keyword-semantic-engine/)

## 体验

1. 页面默认载入标注为合成的示例。切换 SKU，点关系图节点或文字标签查看五维依据和原表证据。
2. 点顶栏「AI 补词典」，在本机配置 `GEMINI_API_KEY` 后可调用 Gemini 分析未识别词，在线演示也可载入预录快照体验「AI 提议 → 反幻觉校验 → 人工采纳 → 重算对比」。
3. 上传两类关键词表。SKU 可用 XLSX、CSV、TSV 导入，也可输入编号通过已授权的京准通接口查询。词表与 SKU 准备好后点「开始匹配」。
4. 切换「核心推荐 / 待核验 / 已排除」，或进入清单搜索。导出各 SKU 的核心词 Top N CSV（含 AI 词条溯源）。

两份关键词表都至少需要一列关键词。SKU 表至少要有 SKU ID 和商品名称，建议提供品类、品牌、可售价格、配置、适用场景和型号。多值请用竖线分隔。站内三类模板包含示例字段。

## 本地运行

Node.js 22.18 或更新版本。

```sh
npm ci
npm test
npm run eval
npm run build
npm run preview
```

词表和匹配结果保留在当前浏览器会话。静态构建产物位于 `dist/`，可在本地或 GitHub Pages 子路径运行。Gemini 词典扩展与京准通 SKU 查询均运行在本机服务，凭证写入 `.env.local`（见 `.env.example`），不进入前端产物。

## 方法

- [评分、候选与业务边界](docs/methodology.md)
- [AI 语义词典扩展与评测](docs/ai-lexicon.md)
- [输入表和字段口径](docs/input-schema.md)
- [京准通 SKU 查询与本机授权](docs/jd-lookup.md)

代码采用 [Apache-2.0](LICENSE)。

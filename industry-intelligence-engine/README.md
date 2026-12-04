# AI 行业趋势洞察引擎

AI Business Intelligence Lab 的行业研判工作台，面向战略、品类和产品团队。用多源信号回答行业发生了什么、哪些因素可能驱动变化、企业应优先验证什么。

[打开在线交互演示](https://roylzy.github.io/ai-business-intelligence-lab/industry-intelligence-engine/)

## 体验

1. 默认展示「3C 电商经营」下的京东案例。也可切换同组的淘宝天猫、抖音或小红书，或进入「数码科技」。点左栏「内容电商与全域零售」查看总览，其下的四个子项对应内容种草、直播成交、货架承接与会员复购。
2. 打开「评分拆解」核对五项得分。查看来源时，可展开原始周序列、反例及不可比原因。
3. 切换 6、18、36 个月及上行、基准、下行情景，或用滑杆调整驱动强度。
4. 阅读执行人、验证条件和停手规则。导出趋势证据卡，其中包含复算输入。

随附八组公开合成样本和三十六个信号，涵盖重复转载、采集覆盖变更和零基线案例。四个平台案例分别侧重搜索承接、版本比较与活动经营、实测内容与结算、场景笔记与有效问询。样本入口见 [src/data.mjs](src/data.mjs)，经营链路样本见 [src/retail-routes.mjs](src/retail-routes.mjs)。

演示使用静态样本快照。右上角的合成样本日期是最后一个样本周，公开核验日期另列。观察数据随数据版本更新，调整评估窗口和情景参数会重算当前快照中的结果。

「周度公开研判」读取 [data/weekly-review.json](data/weekly-review.json)，展示核验日期、查阅窗口和各证据的实际所属期。GitHub Pages 使用最近提交的公开快照。核验当天无新证据时，可标注覆盖缺口并保留有明确日期的背景。真实观察序列可用同口径、获授权的数据单独对照。

## 本机运行与 Gemini 周度研判起草

```sh
npm run dev
```

打开 [本地工作台](http://127.0.0.1:4202/) 。Node.js 22.18 或更新版本可运行 `node --test`。

复制 `.env.example` 为 `.env.local` 并填入 `GEMINI_API_KEY` 后，可在页面点击「AI 起草初稿」或运行命令行脚本：

```sh
npm run draft:weekly -- --input sources.json --output data/weekly-review.draft.json
```

系统调用 Gemini Interactions API（默认 `gemini-4-hydrogen`）提炼结构化初稿，并通过来源白名单与日期口径校验拦截伪造链接；人工审核后再替换 `data/weekly-review.json` 发布。线上 GitHub Pages 提供预录起草示例。

## 部署与许可

入口为 `index.html`。将 `index.html`、`styles.css`、`src/`、`data/` 和 `docs/` 一同放到静态站点，GitHub Pages 仓库子路径可直接使用相对链接。应用无需构建或 API 凭证。演示来源、设定和过程见[方法说明](docs/methodology.md)。

代码采用 [Apache 2.0](LICENSE)。

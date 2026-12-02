# 京准通 SKU 查询

在工作台中点「输入 SKU 查询」，再分行或用逗号输入编号。查得的商品可以直接加入现有清单。单批最多 100 个，已导入字段按 SKU 保留，平台未返回的编号单列。

本地使用京准通开放接口 `jingdong.ads.dsp.rtb.getSkuDetailInfo`，按快车商品计划查询。当前只采用该接口确认返回的 SKU ID 和商品名称。可核实的品类、品牌、可售价格、规格和场景可以补录。价格或规格缺失时，涉及这些条件的关键词按原规则进入待核验。

## 配置

使用具备该 API 权限的京准通开放平台应用，并完成相关账号的 OAuth 授权。京准通文档列出「ISV 站内广告优化」及「京准通投放 V2」权限包。后台可通过自己认可的安全方式写入项目本地 `.env.local`，或使用进程环境变量。

```dotenv
JD_APP_KEY=
JD_APP_SECRET=
JD_ACCESS_TOKEN=
```

通常 `JD_AUTH_TYPE` 采用默认 `0`。若使用已授权的商家、主子账号或代理模式，按京准通授权关系配置 `JD_AUTH_TYPE` 和 `JD_ACCESS_PIN`。只在本机 `npm run dev` 或 `npm run preview` 启动时加载，修改配置后重启。变量不使用 `VITE_` 前缀，凭证不进入前端构建文件或公开仓库。

SKU 查询只把输入编号送京准通接口，与关键词文件和匹配结果分开处理。静态 GitHub Pages 没有此本机后端，可继续使用文件导入。部署到其他环境前，需核对京准通应用权限及部署条件。

- [京准通 SKU 查询文档](https://opendoc.jd.com/ads_api/jzt/api/word/common/getSkuInfo.html)
- [京准通入驻与授权](https://opendoc.jd.com/ads_api/jzt/api/word/settle.html)
- [京东 API 调用和签名](https://open.healthjd.com/docs/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97/%E5%BC%80%E6%94%BE%E5%B9%B3%E5%8F%B0-%E8%B0%83%E7%94%A8API/)

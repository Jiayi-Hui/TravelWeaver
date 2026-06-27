# TripWeaver

一个“复杂旅行购票助手”的本地可运行 PWA 原型。

当前版本是静态 PWA：内置模拟票源、组合优化器、Agent 辩论、购买包和风险提示。真实上线时可以把 `src/app.js` 里的 mock provider 换成 Amadeus、Sabre、NDC、OTA、Stripe/Adyen 等真实适配器。

## 运行

```bash
python3 -m http.server 4173
```

然后打开：

```text
http://127.0.0.1:4173
```

## PWA / Vercel 发布

这个项目可以直接部署到 Vercel，作为 MVP1 的 PWA 版本。

```bash
vercel
```

或把项目推到 GitHub 后，在 Vercel 导入仓库，Framework Preset 选 `Other`，Build Command 留空，Output Directory 留空。

PWA 文件：

- `manifest.json`：安装信息、主题色、图标。
- `sw.js`：离线缓存和静态资源缓存。
- `assets/icons/`：App 安装图标。
- `vercel.json`：Service Worker 和 manifest 的部署 headers。

iPhone 用户需要用 Safari 打开网址，然后点分享，选择“添加到主屏幕”。Android/Chrome 通常会出现安装提示。

## 已实现

- 多城市/开口程行程编辑
- 预算、舱位、行李、自助转机、分开出票约束
- Mock 供应商：航司 NDC、OTA 组合、GDS 联运、廉航接驳
- 综合/价格/耗时/风险排序
- 购买包：锁价、出票方式、行李一致性、风险提示
- Agent Team 视角：产品经理、架构师、消费者、机票伤患者
- 接入架构说明：Demand Parser、Supplier Mesh、Bundle Optimizer、Checkout Guard
- PWA 安装支持：manifest、service worker、离线缓存、安装图标
- Travelpayouts 后端代理：可用缓存最低价补全每段参考价格，不在前端暴露 API token

## Travelpayouts 配置

不要把 Travelpayouts token 写进 `src/app.js` 或任何前端文件。部署到 Vercel 后，在项目 Environment Variables 添加：

```text
TRAVELPAYOUTS_TOKEN=<your-token>
```

然后重新部署。前端会请求 `/api/travelpayouts`，由 Vercel Serverless Function 代为调用 Travelpayouts。

当前接入使用 Aviasales/Travelpayouts 的缓存最低价数据，只作为参考价，不保证实时可买、不负责出票。正式购买仍需跳转供应商 checkout 确认价格、行李、退改签和可用性。

## 生产化方向

- 接票源：Amadeus Self-Service、Sabre、Duffel/NDC、航司官网、OTA affiliate。
- 接支付：Stripe/Adyen，支付前必须锁价并确认 fare rules。
- 接保障：自助转机保护、误机保险、行李保障。
- 接账户：旅客资料、护照/签证规则、常旅客号、发票。
- 接风控：重复出票、姓名拼写、航段冲突、MCT、过境签、机场切换。

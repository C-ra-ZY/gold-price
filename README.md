# gold-price

一个可直接发布的单页静态看板，核心文件是 `public/index.html`。

页面会在浏览器中直接请求公开数据源并渲染：
- 黄金现货（USD/oz）
- USD/CNY 与 USD/CNH
- 人民币克价与盎司价（前端计算）

## 当前模式

- 单 HTML 文件：样式和脚本都内联在 `public/index.html`
- 无后端依赖：不需要 `/api/market-data`
- 自动刷新：默认每 60 秒拉取一次
- 多级降级：主源失败后自动切换备用源，并使用本地缓存兜底

## 数据源

- 黄金主源：`https://proxy.kitco.com/getPM?symbol=AU&currency=USD`
- 黄金备用：`https://api.gold-api.com/price/XAU`
- 汇率主源：`https://open.er-api.com/v6/latest/USD`
- 汇率备用：`https://api.exchangerate.fun/latest?base=USD`
- 汇率 CDN 兜底：`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`

## 本地预览

推荐用本地 HTTP 服务（避免 `file://` 跨域限制）：

```bash
python3 -m http.server 8080
```

打开：`http://localhost:8080/public/`

## GitHub Pages 自动发布

仓库已包含 workflow：`.github/workflows/deploy-pages.yml`。

该 workflow 会在以下情况触发：
- push 到 `single-page`
- push 到 `main`
- 手动触发（`workflow_dispatch`）

### 一次性配置

1. 进入 GitHub 仓库 `Settings` -> `Pages`
2. 在 `Build and deployment` 中将 `Source` 设置为 `GitHub Actions`

### 触发发布

- 推送到 `single-page` 或 `main` 分支会自动触发发布
- 也可在 Actions 页面手动运行 `workflow_dispatch`

发布后页面地址通常为：

`https://<github-username>.github.io/<repo-name>/`

## 注意事项

- 页面是纯前端直连第三方 API，若第三方 CORS 或可用性波动，页面数据会受影响。
- 代码内已实现多源降级和本地缓存，但不保证第三方服务长期稳定。
- 推荐通过 HTTP 预览（如 `python3 -m http.server`），不要依赖 `file://` 直接打开。

## 当前仓库保留内容

这是一个精简后的静态发布仓库，核心只保留：
- `public/index.html`
- `.github/workflows/deploy-pages.yml`
- `README.md`

## 目录结构

```text
public/
  index.html
.github/
  workflows/
    deploy-pages.yml
```

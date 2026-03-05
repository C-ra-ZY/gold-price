# gold-price

一个基于 **Bun + Hono + TypeScript** 的实时金价看板项目，提供：

- 黄金现货（美元/盎司）
- 美元兑人民币汇率（USD/CNY、USD/CNH）
- 自动换算人民币克价、盎司价

前端为单页静态页面（`public/index.html`），默认每 60 秒自动刷新一次数据。

## 核心特性

- 双源金价：主源 `proxy.kitco.com`，失败时自动回退到 `api.gold-api.com`
- 汇率来源：`tw.rter.info`
- 后端接口：`GET /api/market-data`
- 统一返回金价、汇率和计算结果，便于前端直接展示

## 技术栈

- Runtime：Bun
- Server：Hono
- Language：TypeScript（ESM）
- Frontend：Vanilla HTML/CSS/JS
- Test：bun:test

## 快速开始

### 1) 安装依赖

```bash
bun install
```

### 2) 本地开发

```bash
bun run dev
```

访问：`http://localhost:3000`

### 3) 生产启动

```bash
bun start
```

## 常用命令

```bash
# 测试
bun test

# TypeScript 类型检查
bunx tsc --noEmit
```

## 接口说明

### `GET /api/market-data`

返回结构（示意）：

```json
{
  "gold": {
    "usdPerOunce": 2650.5,
    "lastUpdated": "...",
    "changeUsd": 12.3,
    "changePercent": 0.47,
    "previousClose": 2638.2,
    "source": "..."
  },
  "fx": {
    "usdToCny": 7.24,
    "usdToCnyTimestamp": "...",
    "usdToCnh": 7.25,
    "usdToCnhTimestamp": "...",
    "source": "..."
  },
  "computed": {
    "cnyPerGram": 616.8,
    "gramsPerOunce": 31.1034768,
    "usdPerGram": 85.2,
    "cnyPerOunce": 19188.6
  },
  "fetchedAt": "2026-03-05T01:54:00.000Z"
}
```

失败时返回：`502` + `{"error":"Failed to load market data"}`

## Docker 部署

### 构建镜像

```bash
docker build -t gold-price:latest .
```

### 使用 compose 启动

```bash
docker compose up -d
```

默认端口映射：`6888:3000`

## deploy.sh 一键部署

项目包含 `deploy.sh`，支持从本地构建镜像并上传到远端部署。

1) 在项目根目录创建并配置 `.env`（已被 `.gitignore` 排除）：

```dotenv
DEPLOY_HOST=your-server-host
DEPLOY_USER=your-ssh-user
DEPLOY_PORT=22
DEPLOY_REMOTE_DIR=/vol1/1000/projects/gold-price
```

2) 执行：

```bash
./deploy.sh
```

如需覆盖默认值，可使用参数（如 `--host`、`--remote-dir` 等）。

## 目录结构

```text
src/
  server.ts
  market-data.ts
  types.ts
  __tests__/
public/
  index.html
deploy.sh
docker-compose.yaml
Dockerfile
```

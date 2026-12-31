# 植愈日记 (Florist)

记录你养的植物与养护日常的小应用。前端是 UniApp（H5 + 微信小程序），后端是 NestJS + MySQL，AI 能力由一个无状态的 Python 服务提供。

功能范围：

- 微信登录：小程序内微信登录；H5 用小程序码扫码登录（两端同一 openid、同一账号）。
- 绿植管理：列表、详情、添加、编辑（含昵称）、删除。
- 养护记录：浇水 / 施肥 / 修剪等 7 种动作 + 备注 + 可选图片。
- AI：每盆植物每天结合自身养护数据与天气生成养护建议；拍照识别暂未接入，添加绿植直接手动填写。
- 天气：Open-Meteo 免 key 数据源，设置城市名即可显示天气并参与建议。

## 技术栈

| 层 | 方案 |
|---|---|
| 包管理 | pnpm workspace（monorepo） |
| 前端 | UniApp + Vue 3 + TypeScript + Pinia + UnoCSS |
| 后端 | NestJS 11 + Prisma 7（MariaDB adapter） |
| AI 服务 | Python FastAPI + ChromaDB + OpenAI 兼容 LLM |
| 数据库 | MySQL 8.4 |
| 共享层 | `packages/contracts`（类型与枚举） |
| 部署 | Docker Compose + GitHub Actions + GHCR |

## 仓库结构

```text
├── apps/
│   ├── client/              UniApp 前端（H5 + 微信小程序）
│   └── server/              NestJS 后端 REST API（前缀 /api）
├── packages/
│   └── contracts/           前后端共享类型与枚举
├── services/
│   └── ai-agent/            Python AI 服务（识别 + 每日建议 + 知识库）
├── deploy/                  生产部署（Compose + redeploy 脚本）
├── docs/                    方案、设计规范与架构文档
└── .github/workflows/       CI/CD
```

## 环境要求

- Node.js 20+、pnpm 10.10+
- Docker（本地 MySQL 与生产部署）
- Python 3.11+（AI 服务）
- 微信开发者工具（小程序端）

## 快速开始

```bash
pnpm install

# 1. 配置服务端（apps/server/.env），至少填 SESSION_SECRET 与微信小程序 AppID/Secret
cp apps/server/.env.example apps/server/.env

# 2. 客户端 env 只有两项（apps/client/env/.env.development 已按示例提供）
# 3. AI 服务配置（services/ai-agent/.env）
cp services/ai-agent/.env.example services/ai-agent/.env

# 4. 启动 MySQL 并建表
pnpm dev:db
pnpm db:deploy

# 5. 一键启动（MySQL + 后端 + AI 服务 + H5）
pnpm dev
```

打开 http://localhost:9000 。

H5 本地登录需要小程序扫码：先在微信开发者工具运行小程序（`pnpm dev:mp-weixin`，用 `WECHAT_MINIPROGRAM_ENV_VERSION=trial` 指向体验版或本地调试），再用微信扫码确认。

### AI 服务本地运行

```bash
cd services/ai-agent
python -m venv .venv && . .venv/Scripts/activate   # Windows Git Bash；macOS/Linux 用 .venv/bin/activate
pip install -r requirements.txt
python scripts/ingest_knowledge.py --rebuild      # 可选：建立向量索引（无 EMBEDDING_API_KEY 自动降级关键词）
uvicorn app.main:app --port 8000
```

## 常用命令

```bash
pnpm dev                    # 全栈启动
pnpm dev:h5                 # 仅 H5（9000）
pnpm dev:mp-weixin          # 小程序开发
pnpm dev:server             # 后端 watch（3000）
pnpm dev:agent              # AI 服务（8000）
pnpm typecheck              # 全仓类型检查
pnpm --filter @florist/client build:h5
pnpm --filter @florist/client build:mp-weixin
pnpm --filter @florist/server build
```

## 部署

见 [deploy/README.md](deploy/README.md)。push 到 `main` 后由 GitHub Actions 构建三个镜像并自动部署到服务器。

## 文档

- [docs/redesign-plan.md](docs/redesign-plan.md) — v2 方案与执行计划（契约以此为准）
- [docs/design/](docs/design/) — 设计 tokens / 页面规格 / 文案规范
- [docs/architecture.md](docs/architecture.md) — 工程架构说明
- [CLAUDE.md](CLAUDE.md) — 给协作开发者的仓库约定

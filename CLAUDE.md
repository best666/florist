# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Florist (植愈日记)** — a plant care journal app. Monorepo with pnpm workspaces. TypeScript full-stack, Python AI agent. Targets H5 (mobile web) + WeChat Mini Program via UniApp.

Scope is intentionally small:
1. 微信登录：小程序微信登录；H5 小程序码扫码登录（同一 openid、同一账号）。
2. 绿植管理：列表、详情、添加、编辑（含昵称）、删除（软删除）。
3. 养护记录：动作 + 备注 + 可选图片，单条可删。
4. AI：每盆每天基于自身养护数据与天气生成养护建议；知识库供建议与识别归一使用。拍照识别暂未接入：添加绿植弹层不提供入口，直接手动填写。

不在范围内：会员、社区、管理后台、备份恢复、提醒推送、主题切换、离线批量同步、回收站、撤回、病虫害诊断、AI 对话、分享海报、定位。

## Commands

```bash
# Development
pnpm dev                    # Start everything (MySQL + server + AI agent + H5)
pnpm prod                   # Start in production mode
pnpm dev:h5                 # H5 frontend only (port 9000)
pnpm dev:mp-weixin          # WeChat Mini Program dev
pnpm dev:server             # NestJS backend in watch mode (port 3000)
pnpm dev:agent              # AI agent uvicorn (port 8000)
pnpm dev:db                 # Start MySQL Docker container

# Build
pnpm build                  # Build entire workspace
pnpm build:prod             # Production H5 build
pnpm --filter @florist/contracts build   # Build shared types (required before server/client)
pnpm --filter @florist/client build:mp-weixin

# Database
pnpm db:deploy              # Apply Prisma migrations using apps/server/.env DATABASE_URL
pnpm db:init-test           # Apply migrations to florist_test database
pnpm --filter @florist/server prisma:generate
pnpm --filter @florist/server prisma:migrate:dev   # Create new migration

# Type checking
pnpm typecheck

# AI agent（本地 .venv，Python 3.11+）
cd services/ai-agent && python scripts/ingest_knowledge.py --rebuild   # 知识库向量入库（无 EMBEDDING_API_KEY 时降级关键词）

# Formatting
pnpm format
pnpm format:check
```

### Database Reset

```bash
docker exec florist-mysql mysql -uflorist -pchangeme -e "DROP DATABASE IF EXISTS florist_test; CREATE DATABASE florist_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
pnpm db:deploy              # Apply to florist (development)
pnpm db:init-test           # Apply to florist_test
```

## Architecture

### Monorepo Layout

```
apps/client/          UniApp (Vue 3 + Pinia + UnoCSS) — H5 + WeChat Mini Program
apps/server/          NestJS 11 + Prisma 7 — REST API on port 3000, prefix /api
packages/contracts/   Shared types & 5 enums (must build first)
services/ai-agent/    Python FastAPI — stateless AI service on port 8000
deploy/               Production Compose (MySQL + server + ai-agent + nginx client)
docs/design/          tokens / pages / copy specifications (authoritative for UI)
docs/redesign-plan.md Full v2 specification
```

### Server Module Map (7 business modules + infra)

| Module | Purpose |
|---|---|
| auth | 微信登录（小程序 + H5 扫码）、Bearer token 守卫（全局 AuthGuard） |
| users | `GET/PATCH /users/me`，城市名经 Open-Meteo 地理编码写 cityName/cityLat/cityLng |
| flowers | 绿植 CRUD、软删除、`coverUrl` 派生 |
| records | 养护记录列表 / 创建 / 物理删除；watering/fertilizing 同步写 lastWateredAt/lastFertilizedAt |
| image | 上传 + sharp 压缩（长边 ≤1024、JPEG 0.8），存 `var/uploads/{userId}/{yyyyMM}/`，`/uploads` 静态暴露 |
| weather | Open-Meteo 天气预报 + 城市地理编码；`DailyWeather` 按 (cityName, dateKey) 缓存 |
| ai | `POST /ai/identify-plant`（30 次/用户/天）、`POST /ai/daily-advice`（PlantDailyAdvice 缓存、用户锁、forceRefresh 每盆每天 1 次）|
| infra | health（公开）、prisma、common（token、全局 60/min/IP 限流、错误体 `{code, message, traceId}`） |

### Authentication

- **Bearer token（HMAC-SHA256）**：`base64url({"uid","iat","exp"}) + "." + base64url(hmac_sha256(前段, SESSION_SECRET))`，有效期 30 天。服务端只从 token 解析 userId，不信任任何客户端传入的身份字段。
- **小程序登录**：`uni.login` code → `POST /api/auth/login/wechat` → `jscode2session` → `sha256(openid + SESSION_SECRET)` → `User.wechatOpenIdHash`；未命中创建用户，命中登录。
- **H5 扫码登录**：`POST /api/auth/h5/scan` 返回 `{scene, qrBase64, expiresIn:120}`（服务端缓存微信 access_token，调 `wxa/getwxacodeunlimit`，page=`pages/auth/scan`）→ 微信扫码打开小程序确认页 `pages/auth/scan` → `POST /api/auth/wechat/scan/confirm {scene, code}` → H5 每 3 秒轮询 `GET /api/auth/h5/scan/:scene`，首次 `confirmed` 返回 `{token, user}` 并立即删除 scene。scene 存进程内 Map（单实例部署），TTL 120 秒，一次性。

### Data Model (7 tables)

`User, Flower, FlowerImage, CareRecord, CareRecordImage, PlantDailyAdvice, DailyWeather`（见 `apps/server/prisma/schema.prisma`）。
- `Flower.nickname` 必填 1–20 字；`name/category/placement/careDifficulty` 可空。
- 植物软删除（isDeleted/deletedAt），列表与每日建议排除；`GET /flowers/:id` 与记录列表仍可读。
- 记录物理删除（级联 CareRecordImage），不改 Flower 的 lastWateredAt/lastFertilizedAt。
- Public routes: `auth/login/wechat`、`auth/h5/scan`（POST/GET）、`auth/wechat/scan/confirm`、`/health`。

### AI Agent（无状态服务）

- 端点：`POST /identify`、`POST /advice/daily`（均带 `x-api-key`）、`GET /health`（公开）。
- 配置见 `services/ai-agent/.env.example`：`LLM_*`（默认 DeepSeek）、`VISION_PROVIDER` / `VISION_FALLBACK_ORDER`（缺省 `baidu,qwen-vl`）、`BAIDU_PLANT_*`、`DASHSCOPE_API_KEY` / `QWEN_VL_MODEL`、`PLANT_ID_API_KEY`、`EMBEDDING_*`、`API_KEY`、`CHROMA_PERSIST_DIR`。
- 识别：按 fallback order 依次尝试通道，归一化命中知识库别名换标准名；置信度 ≥0.8 high、0.5–0.8 medium；全部失败返回 `identified:false`（HTTP 200）。
- 每日建议：每盆检索知识库 top 3（Chroma collection `plant_knowledge` + 真实 embedding；无 `EMBEDDING_API_KEY` 时降级关键词匹配）→ 单次 LLM 调用 strict JSON → pydantic 校验 → 失败重试 1 次 → 502 `{error:{code,message}}`。
- 知识库：`services/ai-agent/data/knowledge/plants.jsonl`（一行一条，当前 6 种种子植物）；入库脚本 `scripts/ingest_knowledge.py --rebuild` 打印 `indexed=N`。

### Client（UniApp）

- 页面（6 个目录）：`pages/garden/index`（花园，首页 tab）、`pages/flower/index`（植物详情）、`pages/mine/index`（我的，tab）、`pages/auth/scan`（小程序扫码确认）、`pages/privacy/index`、`pages/terms/index`。底部 tabBar：花园 / 我的。
- 弹层（同一时刻只开一个）：`AddFlowerSheet`（添加/编辑绿植，必填只有昵称，其余收在「更多信息」）、`IdentifySheet`（拍照识别，暂未挂载入口）、`RecordSheet`（记一笔）、`ConfirmSheet`。
- Store（3 个）：`auth`（token/user、401 处理）、`flowers`（列表、CRUD、当日建议缓存 items 按 flowerId 合并、key 为服务端 date）、`records`（按植株缓存记录）。
- 存储（明文 `uni.setStorageSync`）：`auth_token`、`user`、`daily_advice`；退出登录/401 三者全清。
- 请求封装：`src/utils/request.ts`（注入 Authorization、401 清存储回登录引导并提示、错误 toast）；上传：`src/utils/upload.ts`（H5 file input + canvas 压缩，小程序 chooseMedia + compressImage；≤5MB，长边 ≤1024）。
- 设计：tokens 在 `uno.config.ts` + `src/styles/global.css`；文案集中在 `src/constants/ui-text.ts`；规范以 `docs/design/` 为准。H5 隐藏 uni 自带导航栏，自绘 `PageHeader`；小程序用系统导航栏。

### Key Patterns

- Entity IDs: `{prefix}-{timestamp}-{random8}`；prefix: usr / flw / fim / rec / rim / adv / wth
- Error body: `{code, message, traceId}`；成功直接返回业务 JSON（无信封）
- `dateKey` 一律按 Asia/Shanghai 计算
- Styling: UnoCSS only，no CSS/SCSS/LESS files except `src/styles/global.css`（变量与基础样式）
- Conditional compilation: `#ifdef H5` / `#ifndef H5` / `#ifdef MP-WEIXIN`
- Page routing: `pages.config.ts` + `src/pages/`，由 `@uni-helper/vite-plugin-uni-pages` 自动生成 `src/pages.json`；`src/manifest.json` 由 `manifest.config.ts` 生成
- 小程序隐私接口：`requiredPrivateInfos: ['chooseMedia', 'chooseImage']`，无 `getLocation`

### Environment Files

**Server**：只读 `apps/server/.env`（gitignored，模板 `.env.example`）：
`PORT, DATABASE_URL, CORS_ORIGIN, SESSION_SECRET, WECHAT_MINI_PROGRAM_APP_ID, WECHAT_MINI_PROGRAM_APP_SECRET, WECHAT_MINIPROGRAM_ENV_VERSION, AI_AGENT_URL, AI_AGENT_API_KEY`。
**Client**：`apps/client/env/.env.development|production` 只有两项：`VITE_APP_TITLE`、`VITE_SERVER_BASEURL`。
**Agent**：`services/ai-agent/.env`（见 `.env.example`），清单见上文 AI Agent 配置。

### Database

MySQL 8.4 in Docker (port 3307)，库 `florist`，用户 `florist` / 密码 `changeme`（开发）；独立 `florist_test` 库。Prisma with MariaDB adapter。迁移在 `apps/server/prisma/migrations/`（v2 迁移 `20261225000000_v2_slim_schema`；一条历史非时间戳迁移已折叠为空操作）。修改 schema 后需 `prisma generate`。

### Constants to Know

- 限流（进程内）：全局 60 次/分/IP；`POST /auth/h5/scan` 10 次/分/IP；`GET /auth/h5/scan/:scene` 不限；识别 30 次/用户/天；每日建议 forceRefresh 每盆每天 1 次
- 记录动作 7 个枚举、植株状态 5 个枚举 — 见 `packages/contracts`
- 2026 年起的历史决策记录在 `docs/redesign-plan.md` 第 9 节（实施补充决策）

## Behavioral Guidelines

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## 工作约定

1. 每个任务动手前先列改动文件清单，再改；只删清单内文件，删前 grep 引用点。
2. 每个任务以"验收"里的命令或手测项为准，不绿不进下一个任务；多文件改动全部改完再统一跑 typecheck / 构建。
3. 不改 `docs/redesign-plan.md` 第 4 节的接口名、字段名、表名、枚举值、环境变量名；要改先写进该文档再做。
4. 文档与代码同批修改；任务完成后同步更新本文件对应小节。
5. 写前端前先读 `.agents/skills/` 的 vue / pinia / unocss / vite / web-design-guidelines，以及 `.claude/skills/` 的 `frontend-design`、`web-design-guidelines`、`humanizer-zh`；界面与文案以 `docs/design/` 三份为准，skill 用于复核与去 AI 味，冲突时以 `docs/design/` 为准。
6. 遇到需求没写到的取舍，按"最小可用 + 写进 `docs/redesign-plan.md` 第 9 节"处理，不自行扩大功能面。

## Project Skills

Skills are stored in `.claude/skills/`. Invoke with `/skill-name` or by mentioning the trigger keywords.

| Skill | 触发关键词 | 用途 |
|---|---|---|
| [debug](.claude/skills/debug.md) | 调试, debug, 最小修改, commit | 定位根因 → 最小修改 → diff + 验证 + git 提交 |
| [batch-fix](.claude/skills/batch-fix.md) | 批量修复, 并行处理 | ≥3 文件先确认范围 → 流水线执行 → 汇总报告 |
| [code-verify](.claude/skills/code-verify.md) | 校验, 类型检查 | 修改后自动 typecheck，遇错即停，过滤已有报错 |
| [ask-dont-guess](.claude/skills/ask-dont-guess.md) | 需要信息, ask first | 缺信息主动问，需决策列选项，禁止猜测 |
| [check-sensitive](.claude/skills/check-sensitive.md) | 提交, commit, 敏感信息, 检查泄露 | 每次提交前检查 API Key、密码、Token 等敏感信息 |
| [frontend-design](.claude/skills/frontend-design/SKILL.md) | 前端设计, 设计方向, redesign | Anthropic 官方设计准则：先定美学方向再写代码，避开模板化/AI 味视觉默认值 |
| [web-design-guidelines](.claude/skills/web-design-guidelines/SKILL.md) | 审查 UI, 无障碍, 设计审查 | Vercel Web Interface Guidelines：按 100+ 条规则审查 UI 代码 |
| [humanizer-zh](.claude/skills/humanizer-zh/SKILL.md) | 润色, 去 AI 味, 文案 | 去除中文文本中的空话与模板化表达，保留事实与作者声音 |

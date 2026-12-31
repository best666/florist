# 植愈日记 工程架构说明

## 1. Monorepo 分层

- `apps/` — 可运行应用（client / server）
- `packages/contracts` — 共享类型与枚举，不承载运行时状态
- `services/ai-agent` — 独立的无状态 AI 服务
- `deploy/` — 生产部署（Compose + 部署脚本）
- 后端单体模块化；前端双端适配，平台差异通过条件编译（`#ifdef` / `#ifndef`）承接

## 2. 后端模块（7 个业务模块 + 基础设施）

| 模块 | 职责 |
|---|---|
| auth | 微信登录（小程序 code 换 openid）、H5 扫码登录（scene 状态机 + 小程序码）、全局 Bearer 守卫 |
| users | 资料读写；城市名经 Open-Meteo 地理编码解析为经纬度 |
| flowers | 绿植 CRUD、软删除、`coverUrl` 派生 |
| records | 养护记录列表 / 创建 / 物理删除；浇水施肥同步更新植株时间 |
| image | 上传 + sharp 压缩（长边 ≤1024，JPEG 0.8），`/uploads` 静态暴露 |
| weather | Open-Meteo 天气预报；按 `(cityName, dateKey)` 缓存到 `DailyWeather` |
| ai | 识别代理、每日建议（缓存 / 用户锁 / forceRefresh 限额） |
| health / prisma / common | 健康检查、数据库连接、token 签名、限流、错误体、traceId |

横切约定：

- 错误体 `{code, message, traceId}`；成功直接返回业务 JSON。
- 全局 `ValidationPipe({ whitelist, forbidNonWhitelisted })`。
- 限流在进程内计数：全局 60 次/分/IP；扫码取码 10 次/分/IP；识别 30 次/用户/天；每日建议强刷每盆每天 1 次。
- 单实例部署假设：限流计数、生成锁、扫码 scene 都在进程内。

## 3. 鉴权流程

### 小程序登录

`uni.login` 取 code → `POST /api/auth/login/wechat` → 微信 `jscode2session` 取 openid → `sha256(openid + SESSION_SECRET)` 查/建 `User.wechatOpenIdHash` → 签发 Bearer token（HMAC-SHA256，30 天）。

### H5 扫码登录

1. H5 调 `POST /api/auth/h5/scan` → 服务端用缓存的稳定版 access_token 调 `wxa/getwxacodeunlimit`（page=`pages/auth/scan`，env_version 取 `WECHAT_MINIPROGRAM_ENV_VERSION`），返回 `{scene, qrBase64, expiresIn: 120}`。
2. 用户微信扫码打开小程序确认页，点「确认登录」→ 小程序 `uni.login` 取 code → `POST /api/auth/wechat/scan/confirm {scene, code}` → 服务端换 openid、登录、把会话绑定到 scene。
3. H5 每 3 秒轮询 `GET /api/auth/h5/scan/:scene`；首次返回 `{status:"confirmed", token, user}` 后立即删除该 scene；超过 120 秒或已用返回 `expired`。

## 4. 数据模型（7 张表）

| 表 | 说明 |
|---|---|
| `User` | 用户；`wechatOpenIdHash` 唯一；城市名 + 经纬度；昵称默认空串 |
| `Flower` | 植物；`nickname` 必填，其余字段选填；软删除（isDeleted/deletedAt） |
| `FlowerImage` | 植物图片；`coverImageId` 由应用层维护 |
| `CareRecord` | 养护记录；`cooldownMinutes` 恒 0 |
| `CareRecordImage` | 记录图片，随记录物理删除级联 |
| `PlantDailyAdvice` | 每日建议缓存；唯一 `(flowerId, dateKey)`，payload 为单盆建议对象 |
| `DailyWeather` | 天气缓存；唯一 `(cityName, dateKey)` |

外键统一 `ON DELETE CASCADE`。`dateKey` 一律按 Asia/Shanghai 计算。

## 5. AI 服务（无状态）

- 三个端点：`GET /health`（公开）、`POST /identify`、`POST /advice/daily`（`x-api-key`）。
- 识别：`VISION_FALLBACK_ORDER` 依次尝试 baidu / qwen-vl / plant-id；命中知识库别名归一；置信度归一为 high / medium / low；全部失败返回 `identified:false`（HTTP 200）。
- 每日建议：对每盆检索知识库 top 3（Chroma `plant_knowledge` + 真实 embedding；未配置 embedding 时降级关键词匹配）→ 拼提示词 → 单次 LLM 调用严格 JSON → pydantic 校验（覆盖每盆、枚举合法）→ 失败重试 1 次 → 502。
- 知识库：`data/knowledge/plants.jsonl`；`scripts/ingest_knowledge.py --rebuild` 重建向量索引。
- 服务端只做编排与缓存：识别请求由服务端把图片转 base64 传给 agent；每日建议结果落库 `PlantDailyAdvice`，并做每用户进程内锁与唯一键冲突兜底。

## 6. 前端结构

| 目录 | 职责 |
|---|---|
| `pages/garden` | 花园首页：问候 + 天气、今日卡、植物网格、添加按钮；未登录登录引导（小程序微信登录 / H5 扫码） |
| `pages/flower` | 植物详情：封面、今日建议、快捷记录、时间线（单条可删）、编辑删除 |
| `pages/mine` | 我的：昵称、城市、协议、退出 |
| `pages/auth/scan` | 小程序扫码确认页 |
| `pages/privacy` / `pages/terms` | 静态协议页 |
| `components/sheets` | AddFlowerSheet / RecordSheet / ConfirmSheet（同一时刻只开一个）；IdentifySheet 暂未挂载入口 |
| `store` | auth / flowers / records 三个 Pinia store |
| `api` | auth / users / flowers / records / ai 请求封装 |
| `utils` | request（鉴权与 401 处理）、upload（压缩上传）、storage（明文本地存储）、time（纯函数）、validate、flower-form、icons |
| `constants` | tokens（颜色表）、ui-text（全部界面文案与枚举中文名） |
| `styles/global.css` | CSS 变量与基础样式 |

页面由 `pages.config.ts` + `src/pages/` 自动生成 `src/pages.json`；`manifest.config.ts` 生成 `src/manifest.json`。设计规范见 `docs/design/`。

## 7. 部署拓扑

```
Browser → 宿主机 Nginx (SSL) → Client 容器 (nginx)
                                 ├── /          H5 静态文件
                                 ├── /api/*     → Server:3000
                                 └── /uploads/* → Server:3000
Server:3000 → MySQL:3306（内部网络）
Server:3000 → AI Agent:8000（内部网络）
```

- 镜像构建与部署由 GitHub Actions 完成（push `main` 触发）。
- Server 启动时执行 `prisma migrate deploy`；上传目录挂在 `server-uploads` 卷；AI 服务 Chroma 目录挂在 `agent-data` 卷（容器限额 512M）。
- Server 与 Agent 的配置变量清单见 `docs/redesign-plan.md` 4.8 / 4.6。

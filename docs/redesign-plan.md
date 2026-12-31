# 植愈日记（Florist）重设计方案与执行计划

> 本文档是交付给 Claude Code 执行的规格书。实现以本文档为准；与旧代码、旧文档冲突处以本文档为准。
> 第 4 节的表名、字段名、接口路径、请求/响应键名、枚举值、环境变量名均为冻结契约，实现时不得改名。

## 1. 目标与范围

把现有的小程序 + H5 养花应用收成一条清晰的单一主线，并重做界面。

保留的功能面只有四个：

1. 登录鉴权：只用微信登录。小程序微信登录；H5 小程序码扫码登录（微信扫码 → 小程序确认 → H5 自动登录）；两端同一 openid、同一账号，数据天然同步。
2. 绿植管理：列表、详情、手动添加、编辑（含昵称）、删除。
3. 养护记录：每盆植物的养护动作 + 备注 + 可选图片。
4. AI：拍照识别植物品种后添加；每盆植物每天基于自身养护数据与天气生成养护建议；知识库供建议与识别归一使用。

不在范围内的功能：会员、社区反馈、管理后台、备份恢复、提醒推送、天气详情面板、定位、成长相册、病虫害诊断、AI 对话、出差托管、自定义分类、离线批量同步、回收站、撤回、分享海报、主题切换、主动推送。

部署前提：服务端按**单实例**部署（现网 compose 即单容器）。限流计数、生成锁使用进程内状态；多实例化时另换共享存储，不在本文档范围。

## 2. 现状基线（对照用）

| 项 | 现状 |
|---|---|
| 前端 | UniApp + Vue3 + Pinia + UnoCSS，10 个页面、6 个 store，约 21,483 行 TS/Vue |
| 后端 | NestJS + Prisma + MySQL，14 个业务模块，约 9,003 行 |
| AI | Python FastAPI，8 个工具 + 记忆/审计/分析/安全层，约 4,461 行 |
| 知识库 | 3 个 JSON 合计 9KB，只有 6 种植物（`services/ai-agent/data/plants/care_guides.json`） |
| 数据表 | 17 张 |
| 已知缺陷 | 无拍照识别品种入口；`api/advice.py` 的 `plant_advices` 恒为空数组；`vector/embeddings.py` 用 sha256 哈希生成随机向量，检索无语义意义；业务接口信任客户端传入的 `x-user-id`，会话可伪造 |

处理方式：旧前端不迁移，6 个页面按本文档设计规范重写；后端按本文档契约重整模块；AI 服务为无状态服务；`User / Flower / FlowerImage / CareRecord / CareRecordImage` 的已用字段名保持不变，旧数据继续可用。

## 3. 产品设计

### 3.1 信息架构

页面 4 个（花园、植物详情、我的、小程序扫码确认）+ 弹层 3 个 + 静态页 2 个。

| 页面 | 只做什么 | 必须有的元素 | 明确不要 |
|---|---|---|---|
| 花园（首页） | 看我的植物 + 今天要做什么 | 顶部一行：问候 + 城市天气（天气现象、温度；未设城市不显示）+ 右侧头像入口（进入「我的」）；底部 tabBar 两项：花园 / 我的；「今日」卡：汇总今天待办（如「2 盆需要浇水」）；植物卡片网格：封面图 1:1、昵称、状态点、今日动作短标签、最近浇水时间；右下「添加」按钮；空状态引导添加第一盆 | 天气详情面板、AI 聊天入口、活动 banner、会员入口 |
| 植物详情 | 看这盆的一切 + 记一笔 | 封面大图；昵称（主标题）+ 品种名（副标题，有则显示）；位置 / 难度 / 入手日期一行元信息（缺项不显示，全空整行隐藏）；「今日建议」卡：动作列表 + 一句依据；快捷记录按钮组（浇水、施肥…）；养护记录时间线（时间、动作、备注、图；单条可删）；编辑、删除 | 成长相册、海报、健康快检、分享 |
| 我的 | 账号与设置 | tabBar 第二项，也可从首页头像入口进入；头像昵称、城市设置、隐私协议、用户协议、退出 | 反馈社区、备份、主题选择、统计宫格、回收站 |
| 小程序扫码确认页（`pages/auth/scan`） | 微信扫码打开后确认登录 | 一行说明 + 「确认登录」按钮 + 成功 / 失败提示；不进 tabBar | 手机号、密码、表单 |
| 弹层：添加绿植 | 手动或识别后保存 | 顶部二选一「拍照识别 / 手动填写」；必填只有昵称；品种名、封面图、品类、摆放位置、养护难度、入手日期、备注选填，收在「更多信息」里；识别结果回填品种名与封面后仍可改 | 识别失败阻塞保存 |
| 弹层：拍照识别 | 拍/选图 → 识别 → 确认 | 选图区、识别中状态、结果卡（品种名、置信度、2–3 个候选、养护要点摘要）、「用这个」按钮 | 低置信自动保存 |
| 弹层：记一笔 | 记一次养护 | 动作类型（7 个枚举）、备注、可选 1 张图、时间（默认现在） | 冷却、撤回倒计时 |
| 静态页 | 合规 | 隐私协议、用户协议（小程序审核需要） | — |

每个页面的状态必须齐：空、加载（骨架屏）、错误（说明原因 + 下一步动作）、成功。未登录时首页显示登录引导，不显示空花园文案。

### 3.2 设计 tokens

写入 UnoCSS theme 与 CSS 变量，全端只用这些值。

| 名称 | 值 |
|---|---|
| 背景 | `#F7F5F0` |
| 卡片 | `#FFFFFF` |
| 主色 | `#2E5A43` |
| 主色浅 | `#E7EEE8` |
| 文字 | `#1F2A24` |
| 次要文字 | `#6B7468` |
| 分割线 | `#E5E3DC` |
| 提醒 | `#B4552D` |
| 字号 | 12 / 13 / 15 / 17 / 20 / 24 |
| 行高 | 1.5 |
| 字重 | 400 / 500 / 600 |
| 圆角 | 卡片 12px、按钮与输入 8px、标签 999px |
| 阴影 | 仅一级 `0 1px 2px rgba(0,0,0,.06)` |

禁止项：渐变色块、玻璃拟态、超大圆角、堆叠 emoji 图标、多层弹窗、满屏提示气泡、`font-900` 这类重字重。

视觉规则：植物卡片以用户实拍封面为主视觉（1:1）；无封面用低饱和底色 + 线描叶子图标占位；图标使用单色线性 SVG；动效只保留页面切换与按钮按下反馈（150–200ms）。

### 3.3 文案规则

- 短句，动词开头，说清做什么和为什么。
- 不用拟人卖萌（"小可爱""温柔地帮你问问"），不堆感叹号，不用「亲」。
- 空状态一句话 + 一个动作，例：「还没有植物。添加第一盆，开始记录。」按钮「添加」。
- 错误提示给下一步，例：「识别没成功，换一张光线更好的照片，或者手动填写。」

## 4. 技术方案

### 4.1 技术栈与目标形态

- 栈不变：UniApp（Vue3 + Pinia + UnoCSS）+ NestJS + Prisma + MySQL + Python FastAPI；仓库仍为 pnpm monorepo。
- 在 `main` 之外开分支 `v2` 实施；`main` 保持可运行，回退即切回 `main`。
- 目标形态：后端业务模块 14 → 7，数据表 17 → 7，前端页 10 → 6（4 功能 + 2 静态），store 6 → 3，AI 服务业务端点 2 个 + `/health`。

### 4.2 登录鉴权

只用微信登录；两端同一 openid、同一账号，数据天然同步。

| 端 | 方式 | 实现要点 |
|---|---|---|
| 小程序 | 微信登录 | `uni.login` → code → `POST /api/auth/login/wechat` → `jscode2session` → openid → `sha256(openid + SESSION_SECRET)` → `User.wechatOpenIdHash`；未命中创建用户，命中直接登录 |
| H5 | 小程序码扫码登录 | 未登录页调 `POST /api/auth/h5/scan` 取码 → 用户微信扫一扫打开小程序确认页 → 点「确认登录」→ 小程序 `uni.login` 取 code，连同 `scene` 发 `POST /api/auth/wechat/scan/confirm` → 服务端换 openid、建/找用户、生成会话 token 绑定该 scene → H5 每 3 秒轮询 `GET /api/auth/h5/scan/:scene`，拿到 `confirmed` 即登录 |
| 会话 | Bearer token | 登录成功返回 `{token, user}`；客户端请求带 `Authorization: Bearer <token>`，服务端只从 token 解析 userId，**不接受客户端传 userId**；无状态、无 refresh token，退出即客户端删除 token |
| token 格式 | HMAC-SHA256 签名 | `base64url({"uid","iat","exp"}) + "." + base64url(hmac_sha256(前段, SESSION_SECRET))`；有效期 30 天；验签失败或过期返回 401 `{code:"UNAUTHORIZED"}` |

扫码登录规则：

- 为什么不用网页扫码：微信开放平台「网站应用」扫码登录只面向企业 / 组织主体，个人主体不能在开放平台新建应用（2026-09-14 起个人主体不再支持创建）。小程序码扫码用的是同一个已发布小程序，openid 与小程序登录一致，不需要 UnionID。
- 小程序码：服务端调 `cgi-bin/token` 取稳定版 access_token（进程内缓存至过期前 5 分钟）→ `wxa/getwxacodeunlimit`，`page="pages/auth/scan"`、`scene=<一次性 32 位随机串>`、`width=280`、`env_version` 取 `WECHAT_MINIPROGRAM_ENV_VERSION`（默认 `release`，联调 `trial`）；失败返回 502 `{code:"QR_GENERATE_FAILED"}`。
- scene 状态放进程内 Map（单实例部署），TTL 120 秒，一次性：确认接口写入 token 后，H5 首次轮询返回 `{status:"confirmed", token, user}` 并立即删除该 scene；之后或服务重启一律返回 `expired`。
- H5 轮询间隔 3 秒；过期显示「二维码已过期」+「刷新二维码」重新取码。
- 确认页照常以本次 `uni.login` 的 openid 为准，不要求小程序端先有会话。

移除：邮箱验证码登录与绑定、H5 微信网页授权及开关、阿里云一键登录（PNVS）、图形验证码、手机号登录、账号绑定、匿名 `local-user` 回退、`GET /auth/me`。旧用户按 `wechatOpenIdHash` 命中即同一账号。

### 4.3 数据模型

共 7 张表：保留 5 张（`User`、`Flower`、`FlowerImage`、`CareRecord`、`CareRecordImage`；已用字段名不变、旧数据继续可用；`User` 删登录方式与邮箱列，`Flower.nickname` 改必填、`name / category / placement / careDifficulty` 改可空），新建 2 张（`PlantDailyAdvice`、`DailyWeather`）；删除 12 张（见 4.3.5）。

#### 4.3.1 字段定义

约定：主键 `id VARCHAR(64)`；时间列一律 `DATETIME(3)`，应用层写 UTC，`dateKey` 按 Asia/Shanghai 计算（4.7）；枚举列存 `VARCHAR`，取值由 DTO 校验；未标「可空」的列均为 `NOT NULL`。

**User**（`usr-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `nickname` | VARCHAR(80) | | `''` | 0–20 字；新用户为空字符串，客户端显示「未设置昵称」 |
| `avatarUrl` | VARCHAR(512) | 是 | | |
| `wechatOpenIdHash` | VARCHAR(64) | 是 | | `sha256(openid + SESSION_SECRET)` hex；唯一 |
| `cityName` | VARCHAR(64) | 是 | | 用户输入的城市名（Open-Meteo 解析后的 `name`） |
| `cityLat` | DOUBLE | 是 | | 纬度，与 `cityName` 同时写、同时清 |
| `cityLng` | DOUBLE | 是 | | 经度，同上 |
| `status` | VARCHAR(32) | | `'normal'` | `normal \| disabled` |
| `lastLoginAt` | DATETIME(3) | 是 | | |
| `createdAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | |
| `updatedAt` | DATETIME(3) | | 更新时写当前时间 | |

索引：`UNIQUE(wechatOpenIdHash)`、`INDEX(status, updatedAt)`。

**Flower**（`flw-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `userId` | VARCHAR(64) | | | 外键 → `User.id`，`ON DELETE CASCADE` |
| `name` | VARCHAR(80) | 是 | | 品种名，0–40 字，选填；为空时卡片与详情只显示昵称 |
| `nickname` | VARCHAR(80) | | | 昵称，必填 1–20 字 |
| `category` | VARCHAR(32) | 是 | | `FlowerCategory`，选填 |
| `placement` | VARCHAR(32) | 是 | | `FlowerPlacement`，选填 |
| `careDifficulty` | VARCHAR(32) | 是 | | `FlowerCareDifficulty`，选填 |
| `careStatus` | VARCHAR(32) | | `'normal'` | `PlantStatus` |
| `coverImageId` | VARCHAR(64) | 是 | | 指向 `FlowerImage.id`，应用层维护，不建外键 |
| `purchasedAt` | DATETIME(3) | 是 | | 入手日期 |
| `note` | VARCHAR(300) | 是 | | 0–200 字 |
| `lastWateredAt` | DATETIME(3) | 是 | | 最近浇水时间，由记录写入时更新 |
| `lastFertilizedAt` | DATETIME(3) | 是 | | 最近施肥时间，同上 |
| `createdAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | |
| `updatedAt` | DATETIME(3) | | 更新时写当前时间 | |
| `isDeleted` | BOOLEAN | | `false` | 软删除标记 |
| `deletedAt` | DATETIME(3) | 是 | | |

索引：`INDEX(userId, isDeleted, updatedAt)`、`INDEX(userId, category)`。

**FlowerImage**（`fim-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `flowerId` | VARCHAR(64) | | | 外键 → `Flower.id`，`ON DELETE CASCADE` |
| `url` | VARCHAR(512) | | | `/uploads/{userId}/{yyyyMM}/{id}.jpg` |
| `compressedUrl` | VARCHAR(512) | 是 | | 本期恒等于 `url`，保留兼容旧数据 |
| `createdAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | |

索引：`INDEX(flowerId)`。

**CareRecord**（`rec-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `userId` | VARCHAR(64) | | | 外键 → `User.id`，`ON DELETE CASCADE` |
| `flowerId` | VARCHAR(64) | | | 外键 → `Flower.id`，`ON DELETE CASCADE` |
| `actionType` | VARCHAR(32) | | | `RecordActionType` |
| `note` | VARCHAR(300) | 是 | | 0–200 字 |
| `cooldownMinutes` | INT | | `0` | 恒为 0，不参与逻辑，对外原样返回 |
| `createdAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | 记录时间，由接口 `createdAt` 写入 |

索引：`INDEX(userId, createdAt)`、`INDEX(flowerId, createdAt)`。

**CareRecordImage**（`rim-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `recordId` | VARCHAR(64) | | | 外键 → `CareRecord.id`，`ON DELETE CASCADE` |
| `url` | VARCHAR(512) | | | 同 `FlowerImage.url` |
| `compressedUrl` | VARCHAR(512) | 是 | | 同 `FlowerImage.compressedUrl` |
| `createdAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | |

索引：`INDEX(recordId)`。

**PlantDailyAdvice**（`adv-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `flowerId` | VARCHAR(64) | | | 外键 → `Flower.id`，`ON DELETE CASCADE` |
| `userId` | VARCHAR(64) | | | 冗余，按用户取当天建议用，不建外键 |
| `dateKey` | VARCHAR(10) | | | `YYYY-MM-DD`（Asia/Shanghai） |
| `payload` | JSON | | | 单盆建议对象，见 4.3.3 |
| `generatedAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | 生成时间 |

索引：`UNIQUE(flowerId, dateKey)`、`INDEX(userId, dateKey)`。

**DailyWeather**（`wth-{timestamp}-{random8}`）

| 列 | 类型 | 可空 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | VARCHAR(64) | | | 主键 |
| `cityName` | VARCHAR(64) | | | 与 `User.cityName` 同值 |
| `dateKey` | VARCHAR(10) | | | `YYYY-MM-DD`（Asia/Shanghai） |
| `payload` | JSON | | | `WeatherSnapshot`，见 4.5 |
| `fetchedAt` | DATETIME(3) | | `CURRENT_TIMESTAMP(3)` | 抓取时间 |

索引：`UNIQUE(cityName, dateKey)`。

#### 4.3.2 关系与删除语义

- 外键统一 `ON DELETE CASCADE`：`User → Flower / CareRecord`；`Flower → FlowerImage / CareRecord / PlantDailyAdvice`；`CareRecord → CareRecordImage`。
- 植物只做软删除：`isDeleted=true, deletedAt=now`，行与关联记录、图片、当日建议都保留；列表、每日建议取 `isDeleted=false`；`GET /flowers/:id` 与记录列表对软删除植物仍可读。
- 记录是物理删除：`DELETE /records/:id` 删 `CareRecord` 行，级联删其 `CareRecordImage` 行；不改 `Flower.lastWateredAt / lastFertilizedAt`。
- `Flower.coverImageId` 不是外键：应用层校验归属后再写；读 `{flower}` 时按它查 `FlowerImage.url` 派生 `coverUrl`。
- 磁盘图片文件不随数据库行删除，孤儿文件清理不在本期范围（4.7）。
- 删除用户不在本期范围（无入口、无接口）。
- 昵称必填：`Flower.nickname` 非空 1–20 字；`name / category / placement / careDifficulty` 可为空，接口返回 `null`，前端展示与 AI 建议按缺省处理（pages.md / 4.6）。

#### 4.3.3 JSON 列结构

- `PlantDailyAdvice.payload`：单盆建议对象，与 `/ai/daily-advice` 的 `items` 元素同构：
  `{flowerId, status, headline, actions: [{type, label, detail}], reason}`。生成成功即整对象落库，读取时原样返回。
- `DailyWeather.payload`：`WeatherSnapshot`，即 4.5 的 7 个字段：`{cityName, weatherText, temperature, tempMin, tempMax, humidity, reportTime}`。

#### 4.3.4 枚举

沿用 `packages/contracts`：`FlowerCategory`（5：succulent / herbaceous / woody / hydroponic / vine）、`FlowerPlacement`（3：indoor_balcony / outdoor_open_air / indoor_shade）、`FlowerCareDifficulty`（3：easy / medium / hard）、`PlantStatus`（5：normal / needs_water / needs_fertilizer / dormant / abnormal）、`RecordActionType`（7：watering / fertilizing / pruning / repotting / pest_control / leaf_cleaning / light_adjustment）。建议 `actions[].type` 另允许 `other`（只在 AI 输出里出现，不入库、不入枚举）。

#### 4.3.5 迁移（一个 migration `20261225000000_v2_slim_schema`）

1. 建 2 张表：`PlantDailyAdvice`、`DailyWeather`（按 4.3.1 字段、默认值、索引）。
2. `User`：加列 `cityName`、`cityLat`、`cityLng`；删列 `phoneHash`、`phoneMaskedCipher`、`cityCipher`、`profileSignature`（`loginType`、`emailHash`、`emailMasked` 若存在也删）。
3. `Flower`：删列 `customCategoryId`、`customPlacementId`、`customCareDifficultyId`、`customCareStatusId`、`priceInCents`、`pendingPurgeAt`；`nickname` 先回填 `COALESCE(NULLIF(nickname,''), name, nickname, '')` 再改 NOT NULL；`name`、`category`、`placement`、`careDifficulty` 改可空。
4. `DROP TABLE` 12 张：`TaxonomyItem`、`RecordUndoLog`、`Member`、`Feedback`、`FeedbackImage`、`FeedbackVote`、`FeedbackComment`、`AiDailyQuota`、`ProxyRequestLog`、`AppConfig`、`ReminderConfig`、`ReminderPushLog`。
5. 旧数据不迁移、不改已用字段值；新增列全部可空（`nickname`、`careStatus`、`cooldownMinutes` 的默认值只对新行生效）。删列与删表按 `information_schema` 判断存在再执行，新旧库通吃（见第 9 节「迁移执行顺序修正」）。

### 4.4 接口约定

通用：

- 前缀 `/api`；除 `auth/login/wechat`、`auth/h5/scan`、`auth/wechat/scan/confirm` 与 `/health` 外都要 `Authorization: Bearer <token>`。
- 成功体直接返回业务 JSON（不包 `code/data` 外壳，去掉 `ResponseTransformInterceptor`）；错误体 `{code, message, traceId}`，HTTP 状态码表达类别（400 参数、401 未登录、404 不存在或非本人、429 限流、502 上游失败）。
- 列表统一 `{items: T[]}`；单对象统一 `{flower}` / `{record}` / `{user}` 这类以类型命名。
- 全局 `ValidationPipe({whitelist: true, forbidNonWhitelisted: true})`，DTO 用 class-validator。
- 所有按 id 的查改删在 SQL 条件里带 `userId`；查不到返回 404，不区分"不存在"与"非本人"。
- ID 格式 `{prefix}-{timestamp}-{random8}`；prefix：`usr` 用户、`flw` 植物、`fim` 植物图、`rec` 记录、`rim` 记录图、`adv` 建议、`wth` 天气。

认证

- `POST /auth/login/wechat`：`{code}` → `{token, user}`（小程序）
- `POST /auth/h5/scan`：无入参 → `{scene, qrBase64, expiresIn}`；`expiresIn` 秒（120），`qrBase64` 形如 `data:image/png;base64,...`
- `GET /auth/h5/scan/:scene` → `{status:"pending"}` | `{status:"confirmed", token, user}` | `{status:"expired"}`（confirmed 只返回一次）
- `POST /auth/wechat/scan/confirm`：`{scene, code}` → `{confirmed: true}`（小程序确认页调）；scene 不存在 / 过期 / 已用返回 404 `{code:"NOT_FOUND"}`；code 换 openid 失败返回 502 `{code:"WECHAT_LOGIN_FAILED"}`

用户

- `GET /users/me` → `{user}`
- `PATCH /users/me`：`{nickname?, avatarUrl?, cityName?}` → `{user}`；`cityName` 传值（1–20 字）时服务端调 Open-Meteo 地理编码解析并写 `cityName/cityLat/cityLng`（见 4.5），解析不到 400 `{code:"CITY_NOT_FOUND"}`，上游失败 502 `{code:"GEOCODE_FAILED"}`；传空字符串清空城市（`cityName/cityLat/cityLng` 置空）

绿植

- `GET /flowers` → `{items: Flower[]}`（仅 `isDeleted=false`，按 `updatedAt` 倒序）
- `POST /flowers`：`{nickname, name?, category?, placement?, careDifficulty?, purchasedAt?, note?, coverUrl?}` → `{flower}`；必填只有 `nickname`（1–20 字），其余缺省存 `null`；`coverUrl` 非空时建 `FlowerImage` 行并写入 `coverImageId`；`careStatus` 缺省 `normal`
- `GET /flowers/:id` → `{flower}`
- `PATCH /flowers/:id`：同 POST 可改字段，另可改 `careStatus`；全部字段可不传；可选字段传空字符串或 `null` 清空（`nickname` 不允许清空，空串 400） → `{flower}`
- `DELETE /flowers/:id` → `{deleted: true}`：软删除（`isDeleted=true, deletedAt=now`）；记录与图片保留；软删除后列表、每日建议均不包含它

记录

- `GET /flowers/:id/records?limit=50`（limit 上限 200）→ `{items: CareRecord[]}`，按 `createdAt` 倒序，每条带 `images: [{url, compressedUrl}]`
- `POST /flowers/:id/records`：`{actionType, note?, imageUrl?, createdAt?}` → `{record}`；`actionType=watering` 同步写 `Flower.lastWateredAt`，`fertilizing` 写 `lastFertilizedAt`（取该盆最新一条记录时间）；`createdAt` 缺省 now，不得晚于当前时间 5 分钟
- `DELETE /records/:id` → `{deleted: true}`（物理删除，级联 `CareRecordImage`）

图片

- `POST /image/upload`（multipart 字段 `file`）→ `{url, compressedUrl}`；服务端用 sharp 压到长边 ≤1024、JPEG 质量 0.8，存 `uploads/{userId}/{yyyyMM}/{id}.jpg`；server 用 `useStaticAssets` 以 `/uploads` 前缀只读暴露，nginx 反代 `/uploads/` 到 server（client 与 server 分容器，nginx 不直读磁盘）
- 上传与引用只允许当前用户自己上传的文件（按上传目录归属校验）

AI

- `POST /ai/identify-plant`：`{imageUrl}` →
  ```json
  {
    "identified": true,
    "speciesName": "绿萝",
    "commonNames": ["绿萝", "黄金葛"],
    "confidence": "high",
    "candidates": [{"name": "绿萝", "score": 0.93}],
    "careSummary": {"light": "…", "watering": "…", "fertilizing": "…", "notes": "…"},
    "source": "baidu"
  }
  ```
  `source ∈ baidu|qwen-vl|plant-id|none`；`confidence ∈ high|medium|low`；`candidates` 最多 3 个、按 score 降序；`imageUrl` 必须是当前用户上传目录下的文件，否则 404。
- `POST /ai/daily-advice`：`{flowerIds?: string[], forceRefresh?: boolean}` →
  ```json
  {
    "date": "2026-12-25",
    "weather": {"cityName": "昆明", "weatherText": "晴", "temperature": 18, "tempMin": 12, "tempMax": 22, "humidity": 55, "reportTime": "2026-12-25T08:00"},
    "items": [{"flowerId": "flw-…", "status": "needs_water", "headline": "今天该浇透了", "actions": [{"type": "watering", "label": "浇水", "detail": "盆土表面已干 2 天，浇到盆底出水"}], "reason": "距上次浇水 5 天，今日气温 22℃"}]
  }
  ```
  - 语义：不传 `flowerIds` 返回当前用户全部未删除植物；传则只处理这些（每个必须属于当前用户，否则 404）。
  - 缓存：逐盆查 `PlantDailyAdvice(flowerId, 今日 dateKey)`；全部命中不发上游请求；缺失的一次批量生成（每批 ≤10 盆）并落库。
  - `forceRefresh=true`：忽略缓存重生成，每盆每天限 1 次，超出 429 `{code:"RATE_LIMITED"}`；重生成写入时覆盖（upsert）。
  - 天气：`weather` 为 `null` 时表示未设城市或天气获取失败，`items` 仍正常返回。
  - 并发：生成时按 `userId` 加进程内锁；`PlantDailyAdvice` 唯一键冲突时读取已写入的 payload 返回，不重复调用。
  - 用户没有未删除植物：不调 agent，返回 `{date, weather, items: []}`。
  - 失败：agent 失败或校验失败返回 502 `{code:"AI_ADVICE_FAILED"}`，不落库、不返回半成品。
- `POST /ai/daily-advice/refresh` 不单独设，刷新走上一条的 `forceRefresh`。

### 4.5 天气（Open-Meteo，免 key）

- 数据源：Open-Meteo（`https://api.open-meteo.com`），免注册、免 key；非商业免费（CC BY 4.0），界面注明来源。
- 设城市：`PATCH /users/me {cityName}` → server 调 `https://geocoding-api.open-meteo.com/v1/search?name={cityName}&count=1&language=zh&format=json`，取 `results[0]` 的 `latitude / longitude / name`，写 `User.cityName / cityLat / cityLng` 并返回 `{user}`。`results` 为空 → 400 `{code:"CITY_NOT_FOUND"}`；上游失败 → 502 `{code:"GEOCODE_FAILED"}`。不存行政区划编码，不内置城市列表，不定位；城市名由用户在「我的」页输入（如「昆明」）。
- 天气：`https://api.open-meteo.com/v1/forecast?latitude={cityLat}&longitude={cityLng}&current=temperature_2m,weather_code,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FShanghai&forecast_days=1`。
  - `temperature` = `current.temperature_2m` 四舍五入取整（℃）；`humidity` = `current.relative_humidity_2m`；`tempMin / tempMax` = `daily.temperature_2m_min[0] / daily.temperature_2m_max[0]` 取整；`reportTime` = `current.time`；`cityName` 取 `User.cityName`。
  - `weatherText` 由 `current.weather_code`（WMO）映射：0 晴；1 晴间多云；2 多云；3 阴；45、48 雾；51、53、55 毛毛雨；56、57 冻毛毛雨；61 小雨；63 中雨；65 大雨；66、67 冻雨；71 小雪；73 中雪；75 大雪；77 米雪；80、81、82 阵雨；85、86 阵雪；95 雷阵雨；96、99 雷阵雨伴冰雹。
  - 未在映射表内的 code 或数值字段非数字 → 视为天气获取失败（`weather=null`，不写缓存，记 warn）。
- `WeatherSnapshot` 字段（冻结）：`cityName, weatherText, temperature, tempMin, tempMax, humidity, reportTime`。无夜温、无风力、无降水概率。
- 缓存：按 `(cityName, dateKey)` 写 `DailyWeather`，当天命中不重复请求。
- 仅服务端调 Open-Meteo，前端不直接请求；首页末尾小字「天气数据来自 Open-Meteo」。

### 4.6 AI agent（`services/ai-agent` 无状态服务）

通用：

- 端点：`POST /identify`、`POST /advice/daily`、`GET /health`；`/identify` 与 `/advice/daily` 带 `x-api-key`（与 server env `AI_AGENT_API_KEY` 一致），不符返回 401；`/health` 公开不校验（容器 healthcheck 与 redeploy 脚本不带 header）。
- 不连 MySQL/SQLite，不存对话与记忆；上下文由服务端传入，输出严格 JSON。单次上游调用超时 60 秒，超时或校验失败重试 1 次，仍失败返回 502 `{error: {code, message}}`。
- 依赖只留：`fastapi, uvicorn, openai, chromadb, pydantic, pydantic-settings, httpx, pillow`。
- 配置：`LLM_BASE_URL / LLM_API_KEY / LLM_MODEL`（默认 DeepSeek）；`VISION_PROVIDER`（`baidu|qwen-vl|plant-id`）与 `VISION_FALLBACK_ORDER`（逗号分隔，缺省 `baidu,qwen-vl`）；`BAIDU_PLANT_API_KEY / BAIDU_PLANT_SECRET_KEY`；`DASHSCOPE_API_KEY / QWEN_VL_MODEL`；`PLANT_ID_API_KEY`；`EMBEDDING_BASE_URL / EMBEDDING_API_KEY / EMBEDDING_MODEL`；`API_KEY`；`CHROMA_PERSIST_DIR`。
- `GET /health` → `{status: "ok", llmConfigured: bool, visionProvider: "…", knowledgeCount: int}`。

每日建议（`POST /advice/daily`）

- 入参：`{date, season, weather: WeatherSnapshot|null, plants: [{flowerId, name（可空，品种名）, nickname, category（可空）, placement（可空）, careDifficulty（可空）, careStatus, note, purchasedAt, lastWateredAt, lastFertilizedAt, records: [{actionType, note, createdAt}]（最近 10 条）}]}`。单次 `plants` ≤10，超过返回 400；分批由服务端负责。
- 流程：对每盆以「品种名（为空用昵称）+ 别名 + 品类（有才用）」检索知识库（每盆 top 3）→ 拼入提示词 → 单次 LLM 调用输出全部植物的建议 JSON。
- 提示词约束：只用给定数据，不编造养护记录；品种名、品类、位置、难度可能为空，缺什么就不引用什么，按已有信息给保守建议；记录为空或 `lastWateredAt` 为空时给保守建议并说明"先观察"；每盆 1 条 `headline`（≤30 字）、1–3 个 `actions`（`label` 动词开头、≤20 字，`detail` ≤60 字）、1 句 `reason`（≤50 字）；`actions[].type` 取 `RecordActionType` 之一或 `other`；`status` 取 `PlantStatus` 之一；只给低风险日常操作，不给农药浓度、灌根剂量等处方；不引用天气、气温等入参之外的数据（`weather=null` 时不提天气）。
- 输出结构与校验（pydantic）：`{items:[{flowerId, status, headline, actions, reason}]}`；`items` 必须覆盖入参每盆且 `flowerId` 一一对应；多出、缺失、枚举越界均判失败。
- 失败处理：agent 返回 502，服务端透传 502 `{code:"AI_ADVICE_FAILED"}`；前端显示「今日建议未生成，稍后再试」；不生成规则假建议。

识别（`POST /identify`）

- 入参：`{imageBase64, mimeType}`（服务端读本地文件转 base64，agent 不回调服务端）。
- 通道 adapter，按 `VISION_FALLBACK_ORDER` 依次尝试，前一个失败或返回空结果才走下一个：
  1. `baidu`：百度智能云植物识别（先 `oauth/2.0/token` 换 access_token 并缓存，再 `plant` 接口）；
  2. `qwen-vl`：阿里百炼 `qwen3-vl-plus`（OpenAI 兼容接口，要求模型返回 strict JSON）；
  3. `plant-id`：Plant.id v3（选配）。
- 归一：`speciesName` 命中知识库 `aliases` 时换成知识库标准 `name`；`careSummary` 优先取知识库条目，未命中时由 LLM 生成并在 `notes` 末尾加「通用建议」；置信度映射：主通道 `score ≥ 0.8` → `high`，`0.5–0.8` → `medium`，其余 `low`；`qwen-vl` 无 score 时按其返回的置信描述映射（确定 0.9 / 可能 0.6 / 不确定 0.3）。
- `identified=false`：全部通道失败即 `{identified:false, speciesName:"", commonNames:[], confidence:"low", candidates:[], careSummary:null, source:"none"}`（HTTP 200，不报 500）；识别不到或 `confidence=low` 时 `candidates` 给最多 3 个候选，前端让用户选或转手动填写。

知识库

- 单 collection `plant_knowledge`；数据文件 `services/ai-agent/data/knowledge/plants.jsonl`，一行一条（UTF-8，无 BOM）：
  `{id, name, aliases[], category, light, watering, fertilizing, soil, temperature, humidity, common_issues, pests, source_url, updated_at}`
- 入库脚本 `services/ai-agent/scripts/ingest_knowledge.py --rebuild`，结束时打印 `indexed=<条数>`，条数等于 jsonl 非空行数。
- 向量用真实 embedding 接口；embedding 未配置或调用失败时降级为名称 / 别名 / 品类关键词匹配并记 warn，不抛 500。
- 现有 6 种植物迁为种子数据。数据爬取与补全不在本文档范围，格式与脚本就位即可。

### 4.7 横切约束

- 时区与日期：`dateKey` 一律按 `Asia/Shanghai`（UTC+8）的 `YYYY-MM-DD` 计算，不依赖容器时区。
- 输入校验上限：`Flower.nickname` 必填 1–20 字、`name` 0–40 字、`note` 0–200 字（`category / placement / careDifficulty` 可空）；`User.nickname` 0–20 字；`CareRecord.note` 0–200 字；枚举字段必须属于第 4.3 节枚举。
- 图片限制：单张 ≤5MB；上传前前端压到长边 ≤1024；仅接受 `jpg/jpeg/png/webp`。
- 限流（进程内计数）：全局 60 次/分/IP；`POST /auth/h5/scan` 每 IP 10 次/分；`GET /auth/h5/scan/:scene` 不占全局限流（每 3 秒轮询）；`POST /ai/identify-plant` 每用户每天 30 次；`POST /ai/daily-advice` 的 `forceRefresh` 每盆每天 1 次；超限 429 `{code:"RATE_LIMITED"}`。
- 计数口径：`POST /ai/identify-plant` 每次请求计 1 次（失败重试再计 1 次；前端重试复用同一 `imageUrl`，不重复上传）；`forceRefresh` 在调 agent 前扣减，生成失败也计入当日 1 次。
- 日志：不打印完整 token、`SESSION_SECRET`、微信 code、openid 明文；错误日志带 `traceId`。
- 删除植物或记录只删数据库行，不删磁盘文件；孤儿文件清理不在本文档范围。
- 客户端存储：只存 `auth_token`、`user` 缓存、当日建议缓存（`uni.setStorageSync` 明文即可）；不做本地加密库、不做离线写队列。
- 前端请求封装：统一 `utils/request.ts`（注入 `Authorization`、401 清 token 回登录、错误弹 `message`）；`utils/upload.ts` 统一压缩与上传。
- 小程序合规：`manifest.json` 声明隐私接口（`chooseMedia`/`chooseImage`），补齐用户隐私保护指引；请求与上传域名走 `VITE_SERVER_BASEURL`。

### 4.8 环境变量（唯一清单，命名以此为准确）

server（`apps/server/.env`）：

| 变量 | 说明 |
|---|---|
| `PORT` | 默认 3000 |
| `DATABASE_URL` | MySQL 连接串 |
| `CORS_ORIGIN` | 允许的 H5 来源，逗号分隔 |
| `SESSION_SECRET` | 会话 token 签名盐（≥32 位随机串） |
| `WECHAT_MINI_PROGRAM_APP_ID / WECHAT_MINI_PROGRAM_APP_SECRET` | 小程序登录与小程序码（H5 扫码） |
| `WECHAT_MINIPROGRAM_ENV_VERSION` | 小程序码指向的小程序版本：`release`（默认）/ `trial` / `develop`；联调扫码确认页用 `trial` |
| `AI_AGENT_URL / AI_AGENT_API_KEY` | agent 地址与 `x-api-key` |

server 不含天气相关环境变量（Open-Meteo 免 key）。

agent（`services/ai-agent/.env`）：见 4.6 配置项。

client（`apps/client/.env`）：`VITE_APP_TITLE`、`VITE_SERVER_BASEURL` 两项，不得增加。

## 5. 任务清单（按顺序执行，每个任务跑完验收再进下一个）

> T0–T3 已在 `v2` 工作区落地；从 T4 开始，进入每个任务前先按该任务的验收项确认现状。
> 登录改全微信 + H5 扫码、植物字段改选填后，已落地的 T2/T3 再改：删 `EmailVerificationCode` 表与 `User.loginType / emailHash / emailMasked`、`nodemailer` 与 `MAIL_*`、`AUTH_H5_WECHAT_ENABLED / WECHAT_H5_*`、`/auth/login/email*`、`/auth/email/bind/code`、`/auth/bind`、`/auth/config`；新增 `/auth/h5/scan`、`/auth/h5/scan/:scene`、`/auth/wechat/scan/confirm`；`Flower.nickname` 必填、`name / category / placement / careDifficulty` 改可空；表数 8 → 7。
> 4.5 节天气改用 Open-Meteo 后，已落地的 T2/T3 先按本文档改：`weather` 模块改调 Open-Meteo、`User.cityCode` 改为 `cityName/cityLat/cityLng`（v2 migration 同步改，去掉 cityCode）、删 `POST /users/me/city` 与 `AMAP_WEB_KEY`、contracts `WeatherSnapshot` 按 4.5 收窄（无 `nightWeatherText/windPower`）并恢复每日建议响应的 `weather`。本地库若已应用 `20261225000000_v2_slim_schema`，改迁移后重建本地库（生产未发布，无影响）。

### T0 设计规范冻结

产出：`docs/design/tokens.md`、`docs/design/pages.md`（每页元素与空/加载/错误/成功状态）、`docs/design/copy.md`。
验收：三份文件存在；`pages.md` 覆盖第 3.1 节表格每一行；tokens 值一字不差取自第 3.2 节。等待人工过目后再开始 T1。

### T1 分支与基线

从 `main` 开 `v2`；`pnpm install && pnpm typecheck` 记下基线错误数。
验收：`git branch --show-current` 输出 `v2`；typecheck 退出码 0 或与基线一致。

### T2 contracts 收口

改 `packages/contracts`：删 member / feedback / weather / taxonomy / 旧 ai 类型；保留 5 个枚举 + flower / record / user / auth / common；建立 `interfaces/florist/ai.ts`（`IdentifyPlantResult`、`DailyAdviceResponse`、`DailyAdviceItem`、`PlantAdviceAction`、`WeatherSnapshot`）与 `auth.ts` 中的 `AuthSession {token, user}`。
验收：`pnpm --filter @florist/contracts build` 通过；`grep -rlE "Member|Feedback|Taxonomy" packages/contracts/src` 0 命中；四个接口类型键名与第 4.4 节 JSON 逐键一致。

### T3 服务端

实现 7 个模块：auth（微信登录 + H5 扫码 + Bearer 守卫）、users、flowers、records、image、weather、ai（另含 health、prisma、common-infra）；migration 按第 4.3 节内容；移除 pnvs / captcha / sms / ai-proxy 本地 fallback / 配额 / 埋点 / 批量同步 / admin / ResponseTransformInterceptor。
验收：
1. `pnpm --filter @florist/server build` 通过；`pnpm db:deploy` 通过；库中表数为 7（`SHOW TABLES`）；
2. `curl /api/health` 200；不带 token 调 `/api/flowers` 返回 401；伪造 token 返回 401；
3. H5 扫码流程：`POST /api/auth/login/wechat`（code 换 token）之外，`POST /api/auth/h5/scan` 返回 `scene` 与 `qrBase64`；带该 scene 调 `/api/auth/wechat/scan/confirm`（body 用测试 code）后轮询 `GET /api/auth/h5/scan/:scene` 拿到 `token`；再轮询返回 `expired`；
4. 带 token 建一盆 → `GET /api/flowers` 查得到 → 改昵称 → 记一条 watering → 记录列表有该条且 `lastWateredAt` 已更新 → `DELETE` 后列表不含、`GET /api/flowers/:id` 仍可读（软删除）；用他人 token 读该盆返回 404；
5. `POST /api/ai/daily-advice` 返回 `items.length` = 未删除植物数，第二次调用服务端日志无第二次上游请求；`forceRefresh=true` 第二次返回 429；
6. 未设城市的用户调 `/api/ai/daily-advice` 返回 `weather=null` 且 `items` 正常；设城市「昆明」后返回 `weather.cityName=昆明` 且字段与 4.5 一致。

### T4 AI agent

重写 `services/ai-agent`（旧目录 `app/memory`、`app/security`、`app/tools`、旧路由与 `vector/` 全删，只按 4.6 重建，不保留兼容层）：三个端点、`x-api-key` 校验、无状态、依赖按 4.6 收口；识别三通道 adapter + 归一；每日建议 RAG + 结构化输出 + pydantic 校验；知识库 jsonl + ingest 脚本 + 种子数据 + 真实 embedding；按 4.6 写提示词。
验收：
1. `uvicorn app.main:app --port 8000` 起，`/health` 返回 `{status, llmConfigured, visionProvider, knowledgeCount}`；
2. 真实绿萝照片调 `/identify`（base64），返回过 pydantic 校验且 `speciesName` 非空；用一张纯色图返回 `identified=false` 且 HTTP 200；
3. `/advice/daily` 传 2 盆 → `items` 长度 2、`flowerId` 集合相等；传 11 盆返回 400；
4. 故意给错 `LLM_API_KEY` → 返回 502，无伪造输出；不带 `x-api-key` → 401；
5. `ingest_knowledge.py --rebuild` 输出 `indexed=<N>` 且等于 jsonl 行数；去掉 `EMBEDDING_API_KEY` 后检索仍以关键词模式返回结果。

### T5 前端重写

按第 3 节重写 4 页（花园 / 植物详情 / 我的 / 小程序扫码确认）+ 3 弹层 + 3 store（auth / flowers / records）+ 2 静态页；tokens 落到 `uno.config.ts` 与全局 CSS 变量；`utils/request.ts`、`utils/upload.ts` 按 4.7；删旧 10 页及配套组件、hooks、api、store、旧 utils（旧 store 只保留重写后的 3 个），不保留兼容层；client env 只留两项。
验收：
1. `pnpm --filter @florist/client build:h5` 通过；小程序端编译通过；
2. `ls apps/client/src/pages` 恰好 6 个目录（含 `auth`）；client env 只有 `VITE_APP_TITLE`、`VITE_SERVER_BASEURL`；`src/static` 无 `cities.json`；
3. 手测 11 项通过：小程序登录、H5 扫码登录、花园列表、手动添加、拍照识别添加并改昵称、改昵称、改城市（输入 昆明）、记一条浇水、看今日建议（含天气行）、删一条记录、删一盆；另外未登录首页显示登录引导、空花园显示空态、tabBar 切换花园 / 我的；
4. 页面无渐变、无玻璃拟态、无 emoji 图标、无 `font-900`（grep 检查）；`manifest.json` 已声明 `chooseMedia`/`chooseImage` 隐私接口、未声明 `getLocation`；首页末尾有「天气数据来自 Open-Meteo」小字（有天气时显示）；
5. 去 AI 味复核：6 个页面用 `.claude/skills/web-design-guidelines` 审一遍（按 `references/command.md` 全量规则，发现即改），全部界面文案过 `.claude/skills/humanizer-zh`，`docs/design/tokens.md` 自查清单逐条勾完；三项结果写在任务完成说明里（各列出发现数与处理）。

### T6 识别准确率测评

样本 40 张（常见室内绿植 15、多肉 10、花卉 10、相似难例 5），三通道各跑一遍，统计 top1 / top3 命中率。
产出：`docs/eval/identify-report.md`（40 行明细 + 汇总命中率 + 主通道结论与置信阈值）。
验收：三通道都有数据；主通道与阈值写入 `services/ai-agent/.env.example` 的 `VISION_PROVIDER`、`VISION_FALLBACK_ORDER`。

### T7 部署与 CI

更新 `deploy/`（env 示例、docker-compose、nginx 去掉 `/admin`、保留 `/uploads/` 反代到 server、server 的 uploads 持久卷）、三个 Dockerfile、CI workflow 的 env 与步骤；env 名称以第 4.8 节为准。
验收：`docker compose -f deploy/docker-compose.prod.yml config` 无报错；CI 三镜像构建通过；compose 中无第 4.8 节以外的 server/agent env；ai-agent `mem_limit` 为 512M。

### T8 文档与 skill 同步

更新 `CLAUDE.md`（模块表、store、页面、端点、env、命令、工作约定）、`README.md`、`docs/architecture.md`；`.claude/skills/` 保留 `debug`、`ask-dont-guess`、`check-sensitive`、`code-verify`，删除 `component-library`、`shortcut-commands`；`.agents/skills/` 的 8 个 antfu skill 保留不动。
验收：`grep -rnE "members|feedback|taxonomy|backups|scheduler|PNVS|x-user-id|emailHash|emailMasked|nodemailer|/auth/bind|MAIL_" README.md CLAUDE.md docs/architecture.md` 0 命中。

## 6. 工作约定（写进 CLAUDE.md）

1. 每个任务动手前先列改动文件清单，再改；只删清单内文件，删前 grep 引用点。
2. 每个任务以"验收"里的命令或手测项为准，不绿不进下一个任务；多文件改动全部改完再统一跑 typecheck / 构建。
3. 不改第 4 节的接口名、字段名、表名、枚举值、环境变量名；要改先写进本文档再做。
4. 文档与代码同批修改；任务完成后同步更新 `CLAUDE.md` 对应小节。
5. 写前端前先读 `.agents/skills/` 的 vue / pinia / unocss / vite / web-design-guidelines，以及 `.claude/skills/` 的 `frontend-design`、`web-design-guidelines`、`humanizer-zh`；界面与文案以 `docs/design/` 三份为准，skill 用于复核与去 AI 味，冲突时以 `docs/design/` 为准。
6. 遇到需求没写到的取舍（如某字段的默认值），按"最小可用 + 写进本文档"处理，不自行扩大功能面。

## 7. 外部依赖与密钥清单

| 用途 | 需要的账号 / 密钥 | 配置项（见 4.8 / 4.6） | 缺失时行为 |
|---|---|---|---|
| 小程序登录与 H5 扫码 | 小程序 AppID / Secret（个人主体即可） | `WECHAT_MINI_PROGRAM_APP_ID / WECHAT_MINI_PROGRAM_APP_SECRET` + `WECHAT_MINIPROGRAM_ENV_VERSION` | 两端登录都不可用 |
| 天气 | Open-Meteo（免注册免 key，非商业免费） | 无配置项 | 建议 `weather=null`，首页天气行隐藏 |
| LLM | DeepSeek API key | `LLM_API_KEY` | 建议与识别归一返回 502 |
| 植物识别（主） | 百度智能云图像识别 key（个人实名送 1 万次，之后 1 万次 29 元） | `BAIDU_PLANT_API_KEY / BAIDU_PLANT_SECRET_KEY` | 回退下一通道 |
| 植物识别（备） | 阿里百炼 key（qwen3-vl-plus） | `DASHSCOPE_API_KEY` | 回退下一通道或 `none` |
| 植物识别（高精度选配） | Plant.id API key（€0.05/次起，注册送 100 次） | `PLANT_ID_API_KEY` | 不使用该通道 |
| 向量检索 | OpenAI 兼容 embedding key（可与百炼共用） | `EMBEDDING_API_KEY` | 降级关键词匹配 |

## 8. 风险与回退

| 风险 | 处置 |
|---|---|
| 重写期间旧前端不可用 | 全部代码在 `v2` 分支，`main` 保持可运行；回退 = 切回 `main` |
| 线上库有旧数据 | 迁移只删未用列与未用表、加 2 表与 3 列（城市），`Flower.nickname` 回填后改必填；上线前 `mysqldump` |
| 识别误判 | 高置信才回填；低置信返回候选；失败不阻塞手动添加 |
| 每日建议成本与幻觉 | 每盆每天一条并落库缓存；手刷每盆每天限 1 次；JSON 强校验，失败明说失败 |
| 外部 key 未就位 | 按第 7 节逐项降级，不阻塞其他功能 |
| 单实例假设 | 限流与生成锁在进程内；部署超过 1 个 server 实例前先改造为共享存储 |

## 9. 实施补充决策

第 4 节未写明、实现时按最小可用补充的约定（与第 4 节冲突时以第 4 节为准）：

- **Flower 响应加 `coverUrl`**：`Flower` JSON 在 4.3 节字段之外派生 `coverUrl: string | null`（由 `coverImageId` 关联的 `FlowerImage.url` 解析），卡片与详情封面图直接用它；`POST /flowers` 的 `coverUrl` 非空时建 `FlowerImage` 并写 `coverImageId`。`PATCH /flowers/:id` 传 `coverUrl` 时：空字符串或 `null` 清空封面（`coverImageId=null`）；传新地址则新建 `FlowerImage` 行并更新 `coverImageId`；不传则不改。
- **User JSON 不含哈希字段**：`{user}` 只返回 4.3 节中可展示字段（不含 `wechatOpenIdHash`、`cityLat`、`cityLng`）；`status` 取值 `normal | disabled`，以字符串联合类型放 `contracts`（不新增枚举，保持 5 个枚举）。
- **CareRecord JSON 含 `cooldownMinutes`**：对应表字段，恒为 0（4.3 节「不参与逻辑」），一并返回。
- **记录时间线 `images` 元素只有 `{url, compressedUrl}`**：不返回 `id/createdAt`（对应 4.4 节 `images: [{url, compressedUrl}]`）。
- **图片上传响应**：`{url, compressedUrl}` 均为 `/uploads/{userId}/{yyyyMM}/{id}.jpg` 相对路径（服务端只存压缩后的 jpg，两者同值）；客户端展示时拼 `VITE_SERVER_BASEURL`。引用校验按 `/uploads/{userId}/` 前缀判断归属，不符返回 404。
- **新用户默认昵称**：空字符串（客户端按 `docs/design/copy.md` 显示「未设置昵称」）。
- **错误码使用清单**：`BAD_REQUEST`(400) / `UNAUTHORIZED`(401) / `NOT_FOUND`(404) / `RATE_LIMITED`(429) / `QR_GENERATE_FAILED`(502 小程序码生成失败) / `WECHAT_LOGIN_FAILED`(502) / `AI_IDENTIFY_FAILED`(502) / `AI_ADVICE_FAILED`(502) / `CITY_NOT_FOUND`(400 城市名解析不到) / `GEOCODE_FAILED`(502 地理编码上游失败) / `INTERNAL_ERROR`(500)。
- **每日建议 agent 入参补充**：`season` 取「春季 / 夏季 / 秋季 / 冬季」（3–5 / 6–8 / 9–11 / 其余）；`plants[].records` 按 `createdAt` 倒序取最近 10 条；日期字段传 ISO 字符串或 null。
- **删除记录不回算植株时间**：`DELETE /records/:id` 只删记录本身（级联 `CareRecordImage`），不改 `Flower.lastWateredAt / lastFertilizedAt`。
- **记录查询范围**：`GET /flowers/:id/records` 对软删除的植物仍可读（与 `GET /flowers/:id` 一致）；`POST /flowers/:id/records` 要求植物未删除。`limit` 缺省 50，超过 200 按 200 截断。
- **Flower PATCH 清空语义**：`note` / `name` / `category` / `placement` / `careDifficulty` 传空字符串或 `null` 表示清空；`nickname` 不允许清空（空串 400）；`purchasedAt` 传空字符串视为格式错误（不支持清空）。
- **迁移执行顺序修正**：历史迁移 `manual_add_taxonomy` 非时间戳命名、排在所有时间戳迁移之后；其内容（`Flower.custom*Id` 列与 `TaxonomyItem` 表）在 `20261225000000_v2_slim_schema` 中一并删除。为此 `20261225000000_v2_slim_schema` 的删列改为按 `information_schema` 条件执行（新旧库通吃），`manual_add_taxonomy` 改为空操作（已应用过的旧库不受影响，新库不再产生该表的中间态）。同一迁移同时按 `information_schema` 条件删除旧索引 `User_loginType_updatedAt_idx` 与 `User_emailHash_key`，并用 `MODIFY COLUMN` 设置 `User.nickname DEFAULT ''`、`User.status DEFAULT 'normal'`、`Flower.careStatus DEFAULT 'normal'`、`CareRecord.cooldownMinutes DEFAULT 0`（只对新行生效）。
- **城市更新解析**：`PATCH /users/me` 的 `cityName` 非空时先调 Open-Meteo 地理编码再落库（`cityName` 存解析结果 `name`）；`cityName` 传空串时 `cityName/cityLat/cityLng` 同时置空；不传不改。`POST /users/me/city` 已移除。
- **扫码登录 scene 清理**：每次 `POST /auth/h5/scan` 先清理过期 scene；`GET /auth/h5/scan/:scene` 不占全局限流（`@SkipThrottle`），`POST /auth/h5/scan` 额外限制 10 次/分/IP（`@Throttle`）；确认接口在换 openid 后再复查一次 scene 状态，已确认/过期的 scene 返回 404。
- **server env 文件**：只读 `apps/server/.env`（4.8 节）；删除旧的 `apps/server/env/*.example`，改为 `apps/server/.env.example`。日志级别按 `NODE_ENV` 决定，不新增 env 变量。
- **tabBar 与入口**：`pages.json` 配两项 tabBar（`pages/garden/index` 花园、`pages/mine/index` 我的），图标为 PNG 线性图标两套（未选中 / 选中）；首页问候行右侧头像入口同样进入「我的」。
- **单条记录删除入口**：植物详情时间线每条记录提供删除（确认框 → `DELETE /records/:id` → 从列表移除）。
- **协议主体**：隐私协议与用户协议正文写开发者「best」、联系邮箱 `754393889@qq.com`。
- **扫码登录 scene 存储**：放 `auth` 模块进程内 Map，不新建表；扫码确认页 `pages/auth/scan` 通过 query 参数 `scene` 进入（`onLoad` 读 `options.scene`）。
- **AI agent 资源**：`deploy/docker-compose.prod.yml` 的 ai-agent `mem_limit` 调到 512M（chromadb 常驻内存）。
- **拍照识别入口**：拍照识别当前不接入。前端不提供入口，添加绿植弹层直接手动填写（无顶部二选一、无识别回填）；`IdentifySheet` 组件、`POST /ai/identify-plant`、agent `POST /identify`、契约类型与相关 env 保留，接入时恢复添加弹层顶部二选一与回填。

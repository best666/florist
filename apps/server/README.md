# 植愈日记 · 后端

NestJS 11 + Prisma 7 + MySQL 8.4，REST API 前缀 `/api`，默认端口 3000。

## 模块（7 个业务模块 + 基础设施）

| 模块 | 说明 |
|---|---|
| auth | 微信登录（小程序 + H5 扫码）、全局 Bearer 守卫 |
| users | `/users/me` 资料；城市名经 Open-Meteo 地理编码 |
| flowers | 绿植 CRUD、软删除 |
| records | 养护记录列表 / 创建 / 删除 |
| image | 上传 + sharp 压缩，`/uploads` 静态暴露 |
| weather | Open-Meteo 天气与地理编码，`DailyWeather` 缓存 |
| ai | 识别代理、每日建议缓存与限额 |
| health / prisma / common | 健康检查、Prisma、token / 限流 / 错误体 / traceId |

## 本地开发

```bash
cp .env.example .env   # 填 DATABASE_URL、SESSION_SECRET、微信小程序 AppID/Secret 等
pnpm dev:db            # 启动 MySQL（3307）
pnpm db:deploy         # 应用迁移
pnpm --filter @florist/server prisma:generate
pnpm dev:server        # watch 模式（3000）
```

- 配置变量唯一清单见 `docs/redesign-plan.md` 4.8 节；`apps/server/.env` 为唯一 env 文件。
- 数据模型 7 张表：`User, Flower, FlowerImage, CareRecord, CareRecordImage, PlantDailyAdvice, DailyWeather`。
- 迁移目录 `prisma/migrations/`；修改 schema 后先 `prisma:migrate:dev` 再 `prisma:generate`。
- 单实例部署：限流计数、每日建议生成锁、扫码 scene 都在进程内。

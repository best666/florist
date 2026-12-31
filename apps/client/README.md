# 植愈日记 · 前端

UniApp + Vue 3 + TypeScript + Pinia + UnoCSS，目标平台 H5 与微信小程序。

## 目录结构

```text
src/
├── pages/                 6 个页面目录
│   ├── garden/            花园（首页 tab）
│   ├── flower/            植物详情
│   ├── mine/              我的（tab）
│   ├── auth/scan.vue      小程序扫码确认页
│   ├── privacy/           隐私协议
│   └── terms/             用户协议
├── components/            通用组件（Sheet / ConfirmSheet / PageHeader / PlantCover / AppIcon）与 sheets/（AddFlowerSheet / RecordSheet；IdentifySheet 暂未挂载）
├── store/                 Pinia：auth / flowers / records
├── api/                   接口封装
├── utils/                 request / upload / storage / time / validate / flower-form / icons
├── constants/             tokens（颜色表）、ui-text（界面文案与枚举中文名）
└── styles/global.css      CSS 变量与基础样式
```

## 说明

- 设计 tokens 在 `uno.config.ts` 与 `src/styles/global.css`，规范以 `docs/design/` 为准。
- 客户端 env（`env/.env.*`）只有两项：`VITE_APP_TITLE`、`VITE_SERVER_BASEURL`。
- H5 登录：小程序码扫码登录（`POST /api/auth/h5/scan` → 轮询 `/api/auth/h5/scan/:scene`）。
- 本地存储（明文）：`auth_token`、`user`、`daily_advice`；401 / 退出时全部清除。
- 页面路由由 `pages.config.ts` + `src/pages/` 生成 `src/pages.json`；`manifest.config.ts` 生成 `src/manifest.json`。

## 命令

```bash
pnpm dev:h5                 # H5 开发（9000）
pnpm dev:mp-weixin          # 微信小程序开发
pnpm --filter @florist/client build:h5
pnpm --filter @florist/client build:mp-weixin
pnpm --filter @florist/client typecheck
```

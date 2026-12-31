# syntax=docker/dockerfile:1.7

FROM node:20-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /workspace

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/client/package.json apps/client/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY apps/server apps/server
COPY packages/contracts packages/contracts
RUN pnpm --filter @florist/contracts build
RUN pnpm --filter @florist/server prisma:generate
RUN pnpm --filter @florist/server build:prod

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /workspace/apps/server
COPY --from=build /workspace/apps/server/dist ./dist
COPY --from=build /workspace/apps/server/prisma ./prisma
COPY --from=build /workspace/apps/server/package.json ./package.json
# Prisma 7 的 datasource.url 来自 prisma.config.ts，migrate deploy 运行时需要
COPY --from=build /workspace/apps/server/prisma.config.ts ./prisma.config.ts
COPY --from=build /workspace/apps/server/docker-entrypoint.sh ./docker-entrypoint.sh
COPY --from=build /workspace/packages/contracts /workspace/packages/contracts
COPY --from=build /workspace/node_modules /workspace/node_modules
# pnpm 隔离布局：子包依赖链接在 apps/server/node_modules 下，运行时解析依赖需要一并拷入
COPY --from=build /workspace/apps/server/node_modules ./node_modules
RUN mkdir -p var/uploads .runtime && \
    useradd --create-home --shell /bin/bash florist && \
    chown -R florist:florist var .runtime
USER florist
EXPOSE 3000
CMD ["sh", "./docker-entrypoint.sh"]

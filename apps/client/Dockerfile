# syntax=docker/dockerfile:1.7

FROM node:20-bookworm-slim AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/client/package.json apps/client/package.json
COPY apps/server/package.json apps/server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile

COPY apps/client apps/client
COPY packages/contracts packages/contracts

ARG VITE_APP_TITLE=植愈日记
ARG VITE_SERVER_BASEURL=/api
ENV VITE_APP_TITLE=$VITE_APP_TITLE
ENV VITE_SERVER_BASEURL=$VITE_SERVER_BASEURL

RUN pnpm --filter @florist/contracts build
RUN pnpm --filter @florist/client build:prod

FROM nginx:1.27-alpine AS runner
COPY apps/client/nginx/nginx.conf /etc/nginx/nginx.conf
COPY apps/client/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/client/dist/build/h5 /usr/share/nginx/html
EXPOSE 80

# syntax=docker/dockerfile:1.7
FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.15.0 --activate
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/discord-bot/package.json ./apps/discord-bot/package.json
RUN --mount=type=cache,id=altycoon-pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web
COPY apps/discord-bot ./apps/discord-bot
RUN pnpm --filter @tycoon/shared build
RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build" pnpm --filter @tycoon/api exec prisma generate
RUN pnpm --filter @tycoon/api build
CMD ["pnpm", "--filter", "@tycoon/api", "start"]

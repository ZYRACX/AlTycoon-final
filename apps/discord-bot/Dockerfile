FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.15.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web ./apps/web
COPY apps/discord-bot ./apps/discord-bot
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @tycoon/shared build
RUN pnpm --filter @tycoon/discord-bot build
CMD ["pnpm", "--filter", "@tycoon/discord-bot", "start"]

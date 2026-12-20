# AlTycoon

AlTycoon is a multiplayer mining and tycoon game played through Discord. Players mine resources, explore for materials, craft bars, upgrade inventory capacity, sell items, and improve their pickaxes. A web dashboard lets administrators manage players, game settings, items, and activity.

The project is a pnpm monorepo with a NestJS API, PostgreSQL database, React admin dashboard, and a separate Discord bot. The API is the source of truth for game state and rewards.

## Features

- Discord slash commands and `!` message commands for player gameplay.
- Mining, exploration, inventory, manufacturing, selling, equipment, and leaderboards.
- Player activity history for successful mining and exploration actions.
- Inventory capacity upgrades paid for with in-game money and materials.
- Admin dashboard for player management, game configuration, statistics, and Discord bot status.

## Requirements

- Node.js 20 or newer
- pnpm 12.15.0
- PostgreSQL 18, or Docker Desktop with Docker Compose
- A Discord application and bot token to run the Discord bot

## Run with Docker Compose

This is the simplest way to start the complete stack.

1. Copy `.env.docker.example` to `.env.docker` and replace the example database password, JWT secrets, bot API secret, and pgAdmin password with your own values. Keep `.env.docker` private; never commit real secrets.
2. To start the database, API, and admin web app:

   ```sh
   docker compose --env-file .env.docker up -d --build
   ```

3. To include the Discord bot, set `DISCORD_BOT_TOKEN` (and optionally `DISCORD_APPLICATION_ID`) in `.env.docker`, then run:

   ```sh
   docker compose --env-file .env.docker --profile discord up -d --build
   ```

The Compose setup runs committed database migrations before starting the API. Open the admin dashboard at <http://127.0.0.1:8080> and pgAdmin at <http://127.0.0.1:5050> (unless you changed the ports). See [Docker and local setup](docs/README.md) for pgAdmin, administrator setup, logs, and data migration details.

Stop the stack and keep its database with:

```sh
docker compose --env-file .env.docker down
```

The database is stored in a Docker volume. `docker compose down -v` deletes that volume and its data.

## Run locally for development

Start PostgreSQL and configure the API, web, and optional bot environment files using their example files. The API and web server use local development ports. See [Docker and local setup](docs/README.md) for the PostgreSQL setup and environment variables.

```sh
pnpm install
pnpm --filter @tycoon/shared build
pnpm --filter @tycoon/api exec prisma migrate dev
pnpm --filter @tycoon/api exec prisma generate
pnpm dev
```

Start the Discord bot in another terminal when needed:

```sh
pnpm bot
```

Set `API_URL` in `apps/discord-bot/.env` to the local API address and set its `BOT_API_SECRET` to the same secret used by the API. Do not put secrets in `VITE_` environment variables.

## Discord gameplay

The bot registers these slash commands and supports the corresponding `!` prefix commands:

| Command | Purpose |
| --- | --- |
| `/start` | Create or open a player account |
| `/profile` | View money, level, XP, pickaxe, and mining totals |
| `/mine` | Mine resources (10 reward rolls per successful action) |
| `/explore` | Explore for materials (10 reward rolls per successful action) |
| `/manufacture` | View recipes, start a job, or collect a completed job |
| `/inventory` | View items and current capacity |
| `/upgrade` | Buy the next inventory capacity upgrade using money and materials |
| `/sell` | Sell one item or eligible inventory items |
| `/shop` | View and buy pickaxes |
| `/leaderboard` | View the player leaderboard |
| `/status` | Check API, database, and bot status |

Inventory upgrades have three default tiers: +50 capacity for $500 and 25 Scrap Metal; +50 for $1,500 and 25 Iron Ore; +100 for $5,000 and 20 Copper Bars. Upgrade costs are charged atomically with the capacity increase.

## Project layout

```text
apps/api          NestJS API and Prisma database access
apps/web          React administrator dashboard
apps/discord-bot  Discord player interface
packages/shared   Shared schemas, types, and game constants
docs              Architecture, API, game design, and setup guides
wiki              Player-facing game guide
```

## Development checks

```sh
pnpm typecheck
pnpm test
pnpm build
```

For architecture, game rules, API contracts, and database details, start at [the documentation index](docs/README.md). The player guide is in [wiki/README.md](wiki/README.md).

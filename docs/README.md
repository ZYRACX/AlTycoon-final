# AlTycoon docs and setup

Player wiki: `../wiki/README.md` — simple player guide for items, pickaxes, and
game basics.

Read in this order:

1. `../agent.md` — stack, layout and work rules.
2. `architecture.md` — implemented services and boundaries.
3. `game-design.md` — current player rules and Discord commands.
4. `api.md` — implemented REST APIs and reserved contracts.
5. `client-server.md` — communication paths for the admin web app and Discord bot.
6. `backend-database.md` — API and PostgreSQL interaction.
7. `database.md` — Prisma schema and migrations.
8. `constants.md` — shared constants, environment and error codes.
9. `roadmap.md` — implemented work and known follow-ups.
10. `mining-system.md` — mining design and the multi-mine future plan.

Skills for code changes: `../skills/<name>/SKILL.md` (`web-ui`, `api-module`,
`db-schema`, `game-engine`).

## Run the complete stack in Docker

Docker Compose runs PostgreSQL 18, the NestJS API, the React admin panel served
by Nginx, pgAdmin, and optionally the Discord bot. PostgreSQL and pgAdmin use
named Docker volumes and survive container restarts and `docker compose down`.
Do not use `docker compose down -v` unless you intend to erase the Docker
database and pgAdmin's saved configuration.

1. Install Docker Desktop and start its Linux container engine.
2. Copy `.env.docker.example` to `.env.docker` and replace the placeholder
   database password, JWT secrets, bot API secret and pgAdmin password with
   unique random values. Set `PGADMIN_DEFAULT_EMAIL` to the login you want. Use
   a long hexadecimal database password so it can be placed in the database
   URL without URL escaping.
3. Set `DISCORD_BOT_TOKEN` and optionally `DISCORD_APPLICATION_ID` to run the
   Discord bot. The bot token is a secret; do not commit `.env.docker`.
4. Start the web, API, database and pgAdmin:

   ```sh
   docker compose --env-file .env.docker up -d --build
   ```

   To include the Discord bot:

   ```sh
   docker compose --env-file .env.docker --profile discord up -d --build
   ```

   Compose waits for PostgreSQL, applies committed Prisma migrations, then
   starts the API and web app. The first run creates a fresh database in the
   `altycoon_stack_pgdata` volume. It does not copy data from a separately
   installed/local PostgreSQL instance.

5. Open <http://127.0.0.1:8080> for the AlTycoon admin panel (or the
   configured `WEB_PORT`) and <http://127.0.0.1:5050> for pgAdmin (or the
   configured `PGADMIN_PORT`). Sign
   into pgAdmin with `PGADMIN_DEFAULT_EMAIL` and `PGADMIN_DEFAULT_PASSWORD`.
   Register a server with host `altycoon-db`, port `5432`, maintenance database
   `altycoon`, username `altycoon`, and the `POSTGRES_PASSWORD` value. Use the
   Compose service name as the host; `localhost` inside pgAdmin refers to its
   own container. Both web interfaces are bound to loopback. PostgreSQL itself
   has no host port mapping.
6. Check services and logs:

   ```sh
   docker compose --env-file .env.docker ps
   docker compose --env-file .env.docker logs -f api web pgadmin
   docker compose --env-file .env.docker --profile discord logs -f discord-bot
   ```

7. Create an administrator after registering an account through the app:

   ```sh
   docker compose --env-file .env.docker exec -it altycoon-db psql -U altycoon -d altycoon
   ```

   At the `psql` prompt, run:
   `UPDATE "user" SET is_admin = true, admin_role = 'OWNER' WHERE username = 'your_name';`
   Replace `your_name` with the username you registered.

Stop containers while preserving data with `docker compose --env-file .env.docker
down`. The bot profile is needed on each Compose command that should include
the bot. Discord global command registration can take time to appear in Discord.

### Existing local PostgreSQL data

The Docker stack intentionally creates an isolated database. It does not point
the containerized API at the existing Windows PostgreSQL service and does not
migrate or delete that data. To carry data over, make a PostgreSQL backup and
restore it into the Docker database before switching. Keep the original backup
until the restored app has been checked.

## Run apps directly on the host for development

The full Compose stack is separate from the host development flow. For the
host flow, start PostgreSQL separately, then configure `apps/api/.env`,
`apps/web/.env` and, when needed, `apps/discord-bot/.env` from their examples.
The API and Vite dev server bind to `127.0.0.1`; Vite proxies API routes.

```sh
pnpm install
pnpm --filter @tycoon/shared build
pnpm --filter @tycoon/api exec prisma migrate dev
pnpm --filter @tycoon/api exec prisma generate
pnpm dev
```

Start the Discord bot separately with `pnpm bot`. Its `API_URL` should point to
the host API (`http://127.0.0.1:3000`) and its `BOT_API_SECRET` must match the
API value. Never put a secret in a `VITE_` variable.

The local Windows PostgreSQL service used by this workspace is described in
`../agent.md` §4.1. An optional Docker-only database can also be run through
Compose, but do not point the host API at a container while the local service
already owns port 5432 unless you change the port mapping deliberately.

## Discord setup

On startup the bot registers the global slash commands `/start`, `/profile`,
`/mine`, `/manufacture`, `/inventory`, `/sell`, `/shop`, `/leaderboard` and
`/status`. `/manufacture [recipe] [quantity]` lists recipes, starts a recipe
job (for example `/manufacture recipe:pure_iron quantity:5`), or collects a
ready job. `/status`
checks the API, the database and the bot. It reports status
to the API on startup and every 30 seconds. The admin Discord page shows the
last report and command count.

Application-owned Discord emojis are optional. Missing emojis render with the
Unicode fallbacks in `packages/shared/src/constants.ts`. To upload custom
emojis, use the Discord Developer Portal and these names:

```text
stone, coal, copper_ore, cobalt_ore, iron_ore, gold_ore, diamond, iron_bar, copper_bar, gold_bar,
wooden_pickaxe, stone_pickaxe, iron_pickaxe, gold_pickaxe, diamond_pickaxe
```

Press **Admin → Discord → Refresh emojis** after uploading.

## Checks

```sh
pnpm typecheck
pnpm --filter @tycoon/api test
pnpm --filter @tycoon/web test
pnpm --filter @tycoon/discord-bot build
```

Run every local check together with `pnpm verify`. It builds the shared
package, validates the Prisma schema, typechecks all workspaces and runs the
API and web test suites.

A git hook runs `pnpm verify` before each push and stops the push when a check
fails. Enable it once per clone:

```sh
pnpm hooks:install
```

To skip the hook once, use `git push --no-verify`.

GitHub Actions runs the same `pnpm verify` job on every push and pull request
(`.github/workflows/ci.yml`). A red check blocks merging when the branch is
protected.



# Architecture

## 1. Overview

AlTycoon has five runtime components. The NestJS API owns game rules and is the
only application connected to PostgreSQL. Players use Discord slash commands;
the React application is an administrative dashboard, not the player game.

| Component | Responsibility |
|---|---|
| `apps/web` | React admin dashboard; browser talks to the API over REST and the game namespace WebSocket. |
| `apps/api` | NestJS REST and Socket.IO server, authentication, admin authorization, game services and Prisma access. |
| `apps/discord-bot` | discord.js gateway client, slash command UX, autocomplete, select menu and formatting; no database access. |
| PostgreSQL 18 | Durable accounts, player data, inventory, economy, settings and audit history. |
| pgAdmin | Database administration GUI; connects to PostgreSQL on the Compose network. |

`packages/shared` contains schemas, types, constants and error codes shared by
the API and clients. Discord interactions are translated to HTTP API calls;
the bot never calculates rewards or changes database state itself.

## 2. Runtime diagram

```text
Player in Discord ──Discord Gateway──> Discord bot
                                         │ HTTP + BOT_API_SECRET
Browser ──REST + Socket.IO──> Nginx ───> NestJS API ──Prisma──> PostgreSQL 18
                              serves web ┘
pgAdmin GUI ────────────────────────────────────────────────────> PostgreSQL 18
```

In Docker Compose, the browser reaches Nginx at `127.0.0.1:8080`. Nginx serves
the static React build and proxies `/api/` and `/socket.io` to the API. The API
and PostgreSQL ports are only available on the internal Compose network. The
bot connects to the API using the Compose service name `api` and connects to
Discord over the outbound network.

For host development, Vite serves the web app at `127.0.0.1:5173`, and the API
binds to `127.0.0.1:3000`. `API_HOST` is configurable so the API can bind to
`0.0.0.0` inside its isolated container without exposing that port to the host.

## 3. API and domain boundaries

```text
apps/api/src/
├── common/       # errors, filters, cookies, security middleware
├── config/       # validated environment variables
├── modules/
│   ├── auth/     # username/password accounts, sessions, JWT guards, cleanup
│   ├── admin/    # dashboard, player management, config, audit, bot status
│   ├── bot/      # secret-protected adapter endpoints for Discord
│   ├── game/     # players, mining, manufacturing, inventory, economy, equipment, leveling
│   ├── health/   # database readiness endpoint
│   ├── state/    # reserved for future state API
│   └── actions/  # reserved for future action API
└── prisma/       # Prisma service and PostgreSQL client
```

Controllers validate requests with shared Zod schemas and delegate to services.
Game services own business rules and transactions. Admin and bot controllers
call those same services. Prisma is only used in the API. The bot authenticates
with `Authorization: Bearer <BOT_API_SECRET>` on `/api/v1/bot/*`.

The current game is service based: player operations are mining, manufacturing,
selling, buying/equipping equipment and reading inventory/profile/leaderboard. The
`/state`, `/actions` and event replay contracts in `api.md` are reserved and
not implemented. The Socket.IO gateway currently authenticates its handshake
and joins a user room; state synchronization event handlers are future work.

## 4. Admin web app

The web app authenticates with the account system and calls `/api/v1/admin/*`.
It never connects to PostgreSQL and does not create player accounts. Admin data
uses TanStack Query; writes are validated and authorized by the API. The app
uses REST queries rather than relying on game-state socket updates.

When `VITE_API_URL` is unset, the browser uses its own origin for API and
Socket.IO connections. This supports the Vite development proxy and the Nginx
same-origin proxy in Compose. An explicit `VITE_API_URL` remains available for
separate deployments.

## 5. Discord player interface

`apps/discord-bot` registers nine global commands: `/start`, `/profile`,
`/mine`, `/manufacture`, `/inventory`, `/sell`, `/shop`, `/leaderboard` and
`/status`. `/manufacture <recipe> [quantity]` lists recipes, starts a recipe job,
 or collects a ready job.
`/status`
checks the API health route, the database and the bot. `/sell` uses item
autocomplete and can sell a selected stack or all saleable items. `/shop`
returns an ephemeral select menu; choosing an item buys it or equips it when
already owned. All outcomes come from API responses.

The bot posts connection, command registration, emoji and recent error status
to the API at startup and every 30 seconds. The admin Discord screen displays
the latest report. Application emojis are cached for five minutes; configured
Unicode fallbacks are used for missing names.

## 6. Authentication and security

- Web accounts use scrypt password hashes, short lived access tokens and
  rotating refresh sessions stored as hashes.
- The refresh cookie is `httpOnly`, `SameSite=Lax`, scoped to the auth path,
  and marked `Secure` outside local development.
- Admin role checks run on each administrative request.
- Bot routes require the shared `BOT_API_SECRET`; it is not sent to the browser.
- The Docker web port is bound to `127.0.0.1` by default. Do not expose this
  local Compose configuration directly to the public internet.
- Auth rate limits and login lockouts are stored in PostgreSQL with atomic
  updates, so they are shared by all API instances and survive restarts.
- Express trusts `X-Forwarded-For` only from `TRUST_PROXY` (default `loopback`;
  Compose uses `loopback, 172.16.0.0/12` for the Nginx container). Nginx
  overwrites `X-Forwarded-For` with `$remote_addr`, so direct clients cannot
  spoof their address.
- Production deployment beyond local Compose: terminate TLS at a trusted
  reverse proxy, expose only that proxy, set `TRUST_PROXY` to its exact IP or
  CIDR, keep the API off the public network, and keep bot-to-API traffic on
  HTTPS or a protected private network.

## 7. Transactions and state

Mining, selling, purchases, inventory changes and admin changes use PostgreSQL
transactions for atomic updates. Player rows are locked where concurrent
money or mining writes could conflict. Inventory, player stats, transaction
records and mining records are updated with their corresponding operation.

`GameConfigService` caches configurable values in-process for 30 seconds and
invalidates that cache after writes. This is suitable for the single API
instance in the local stack. If the deployment grows to multiple API instances,
replace the cache with shared invalidation.

## 8. Docker Compose services

| Service | Purpose | Host exposure |
|---|---|---|
| `altycoon-db` | PostgreSQL 18 with persistent named volume | Internal only |
| `pgadmin` | Database GUI with persistent saved settings | `127.0.0.1:5050` |
| `migrate` | Applies committed Prisma migrations, then exits | Internal only |
| `api` | NestJS backend and health check | Internal only |
| `web` | Nginx static frontend and reverse proxy | `127.0.0.1:8080` |
| `discord-bot` | Optional profile `discord`; requires Discord credentials | No inbound port |

See `docs/README.md` for setup, account bootstrap and the distinction between
the Docker database and the existing host PostgreSQL database.

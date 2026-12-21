# Backend and database communication

The NestJS API is the only service that connects to PostgreSQL. The React
admin panel and Discord bot communicate with it over HTTP; neither has a
`DATABASE_URL`. Prisma Client is the database client and `PrismaService` owns
its lifecycle.

## 1. Runtime boundaries

```text
React admin ──REST──┐
                    ├──> NestJS controllers ──> game/auth/admin services
Discord bot ──HTTP──┘                              │
                                          PrismaService / Prisma
                                                   │
                                               PostgreSQL
```

Controllers validate inputs with shared Zod schemas and call services. Domain
services own rules and transactions. Admin and bot routes call the same game
services so each interface receives the same server-decided outcome.

## 2. Reads

Read services select fields needed for their response and return mapped views,
not raw Prisma rows. Sensitive fields such as password hashes and refresh token
hashes must never be included in a client response. A read that informs a write
must occur inside that write's transaction when consistency requires it.

## 3. Game writes

The MVP uses domain service methods rather than a generic `/actions` engine.
The following game changes use one PostgreSQL transaction per operation:

- Mining resolves one active mine (the default mine, or the given `mineId`),
  locks the player row, checks account/cooldown/resource availability, makes
  `MINING_ROLLS` weighted rolls on the mine deposits, fails swings on ore that
  is harder than the equipped pickaxe power, adds the yield to inventory,
  updates XP/level/stats and records the mining operations with `mineId` and
  one `player_activity_log` row with item snapshots and XP earned.
- Mine changes (create, update, disable) lock through one transaction, validate
  the deposit catalog items, keep `item.obtained_from` in sync with active mine
  deposits and write a `MINE_CREATE`, `MINE_UPDATE` or `MINE_DISABLE` audit row.
- Exploration locks the player row, checks account/cooldown/resource
  availability, makes ten weighted rolls, adds the rewards, updates XP/level/stats and writes one
  `player_activity_log` row atomically.
- Selling locks the player row, removes inventory, credits money and writes a
  transaction and player statistics.
- Starting manufacturing locks the player row, checks for an existing job and
  the active recipe, removes the total input from inventory and inserts the job
  snapshot atomically.
- Collecting manufacturing locks the player row, checks that the job is ready,
  adds the total output and the optional byproduct count (rolled once per batch)
  to inventory and deletes the job atomically.
- Admin inventory, balance, equipment, item and settings changes record their
  associated audit entries in the same transaction where applicable.

Player row locks serialize operations that can race on balances, mining
cooldowns and equipment state. If a transaction fails, all writes in that
transaction roll back together. The bot waits for the API response and formats
it; it never decides whether a game operation succeeded.

`/state`, `/actions`, event replay and the pure action engine are reserved for
future work. The `action_log` schema model is present for that design but is not
the current persistence path.

## 4. Configuration and cache

`GameConfigService` loads persisted `game_config` values with shared defaults
and caches them in the API process for 30 seconds. Admin config writes
invalidate the cache. This is appropriate for the single API instance in the
local Docker stack. Multiple API replicas would need shared cache invalidation.

The bot status and emoji report is also held in API memory. The bot sends a
heartbeat every 30 seconds; the admin Discord page treats stale reports as
disconnected. This status is operational metadata, not durable game state.

## 5. Connection and migrations

The API opens its Prisma connection at startup and closes it on shutdown. The
container API connects to `altycoon-db:5432`; host development uses the host's
configured `DATABASE_URL`. Connection pool values are supplied through Prisma's
connection URL parameters.

Migrations live in `apps/api/prisma/migrations`. The Docker Compose `migrate`
service runs `prisma migrate deploy` after PostgreSQL is healthy and before the
API starts. Local development can use `prisma migrate dev`. Never use a reset
command against a database with data you want to keep.

## 6. Rules

- Never connect to PostgreSQL from a controller, gateway, web page or bot.
- Never return raw Prisma rows or secret fields.
- Use parameterized Prisma queries. Raw SQL is limited to justified locking and
  migration cases, with a comment explaining why.
- Keep each use case's transaction boundary in the service that owns it.
- Do not emit a client-visible success before the database transaction commits.
- Keep the existing host database separate from the Docker database unless a
  deliberate backup/restore migration is performed.


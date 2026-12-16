# Security and bug review checklist

Review date: 2026-12-16

This is a code review checklist for the current repository. Checked items are fixes present in the code and supported by build/tests or runtime checks. Unchecked items remain open. This is not a penetration test; deployment-specific controls still need verification.

## Fixed

- [x] **Registration username enumeration:** taken usernames and uniqueness races return the generic authentication response. See `apps/api/src/modules/auth/auth.service.ts`.
- [x] **Bot credential transport:** the Discord bot rejects plain HTTP API URLs for non-local hosts; HTTPS is required remotely. Local loopback and the Docker service hostname remain permitted. See `apps/discord-bot/src/env.ts`.
- [x] **Banned or deleted WebSocket users:** the game gateway checks the user row and refuses missing or banned users. The gateway is registered in `GameModule`, which imports `AuthModule` for `TokenService`. See `apps/api/src/modules/game/game.gateway.ts` and `apps/api/src/modules/game/game.module.ts`.
- [x] **Unbounded in-memory limiter maps:** per-process address and username maps have a maximum size and evict entries when full. See `apps/api/src/common/rate-limit.ts`.
- [x] **Browser response headers:** the production Nginx frontend sends content-type, framing, referrer, CSP, and permissions headers. See `apps/web/nginx.conf`.
- [x] **Manufacturing item references:** recipe saves reject unknown item IDs; active recipes also reject disabled inputs and outputs. Supplied byproduct IDs must exist. See `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`.
- [x] **Build and regression checks:** `pnpm typecheck`, `pnpm build`, API Jest (25 suites, 144 tests), and web Vitest (23 tests) passed during this review. The API tests required a writable `--cacheDirectory` because the default sandbox temp cache can fail with `EPERM`.
- [x] **Docker API startup:** fixed the Nest dependency by importing `AuthModule` into `GameModule`; rebuilt API container became healthy and web started. This also prevents a repeat of the `GameGateway` / `TokenService` startup crash.

## Open security findings

- [ ] **Authentication throttling is process-local.** Counters and login lockouts reset on restart and are not shared by multiple API instances, so an attacker can bypass limits by restarting or spreading attempts across instances. Use a shared store with atomic updates (for example Redis) before running multiple instances or relying on the limits as a production control. Related files: `apps/api/src/common/rate-limit.ts`, `apps/api/src/modules/auth/auth-rate-limit.guard.ts`, `apps/api/src/modules/auth/auth.service.ts`.
- [ ] **Proxy IP handling can rate-limit every Docker user as one address.** Nginx forwards `X-Real-IP`/`X-Forwarded-For`, but Express trust-proxy behavior is not configured. Behind the proxy, `request.ip` can be the proxy/container address, causing one caller to exhaust the auth limit for all callers. Configure trust only for the known proxy network and verify direct clients cannot spoof forwarded headers. Related files: `apps/api/src/main.ts`, `apps/api/src/modules/auth/auth-rate-limit.guard.ts`, `apps/web/nginx.conf`.
- [ ] **Refresh-token rotation is not atomic.** `AuthService.refresh` reads an unrevoked session, then revokes it and creates a new session in separate operations. Concurrent refreshes can both mint valid descendants from the same token. Make consumption conditional/atomic and create the replacement session in the same transaction.
- [ ] **Refresh does not reject a banned account.** The refresh path includes the user but does not check `bannedAt` before issuing another session. A refresh racing with a ban can create a new session after the ban transaction revokes existing sessions; that session may work again after unban. Reject banned users during refresh and make ban revocation race-safe.
- [ ] **Manufacturing can start jobs whose output can never fit a stack.** Batch count and recipe output are each bounded separately, but `start` does not check `outputQuantity * batches` against the output item's stack limit (or a non-stackable item's limit of 1). Inputs are consumed at start, while collection permanently fails the stack check. Validate the final batch quantity before consuming inputs. Related files: `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`, `apps/api/src/modules/game/inventory/inventory.service.ts`, `packages/shared/src/schemas/game.ts`.
- [ ] **Disabling a manufacturing output can strand running jobs.** Collection refuses inactive output items, while disabling an item is allowed even when active jobs reference it. Either prevent disabling items used by running jobs, or let already-started jobs collect their snapshotted output safely.

## Open correctness and robustness findings

- [ ] **Economic values can overflow PostgreSQL `Int`.** Admin-configurable item prices (up to 1,000,000,000), sell multiplier (up to 100), inventory capacity/quantity (up to 1,000,000), and sell-all totals can produce amounts above the 32-bit `Int` columns used for balances and transactions. Add checked arithmetic/business limits or migrate monetary columns to `BigInt`/decimal with matching API types. Related files: `packages/shared/src/constants.ts`, `packages/shared/src/schemas/game.ts`, `apps/api/src/modules/game/economy/economy.service.ts`, `apps/api/prisma/schema.prisma`.
- [ ] **Manufacturing output/byproduct capacity failures need a recoverable path.** Collection correctly rolls back and retains the job when inventory is full, but admins can reduce capacity or change stack rules after a job starts. Validate stack constraints at start and give players/admins a way to recover jobs that become uncollectable after configuration changes.
- [ ] **Confirm production proxy and TLS configuration.** Docker Compose is intentionally a local setup bound to loopback and uses internal HTTP. If deployed beyond that environment, terminate TLS at a trusted proxy, restrict API exposure, configure proxy trust explicitly, and keep bot-to-API traffic on HTTPS or a protected private network.

## Review notes

- The `.env.docker` file is ignored by Git; the review did not print or copy its contents.
- Current local Compose startup was verified with `docker compose --env-file .env.docker`: database healthy, API healthy after rebuild, web started. The optional Discord bot was not started as part of the verification.
- The build currently emits a Vite warning for a minified frontend bundle larger than 500 kB. This is not a failing build or a security issue.

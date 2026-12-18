# Security and bug review checklist

Review date: 2026-12-16
Last fix pass: 2026-12-17

This is a code review checklist for the current repository. Checked items are fixes present in the code and supported by build/tests or runtime checks. Unchecked items remain open. This is not a penetration test; deployment-specific controls still need verification.

## Fixed

- [x] **Registration username enumeration:** taken usernames and uniqueness races return the generic authentication response. See `apps/api/src/modules/auth/auth.service.ts`.
- [x] **Bot credential transport:** the Discord bot rejects plain HTTP API URLs for non-local hosts; HTTPS is required remotely. Local loopback and the Docker service hostname remain permitted. See `apps/discord-bot/src/env.ts`.
- [x] **Banned or deleted WebSocket users:** the game gateway checks the user row and refuses missing or banned users. The gateway is registered in `GameModule`, which imports `AuthModule` for `TokenService`. See `apps/api/src/modules/game/game.gateway.ts` and `apps/api/src/modules/game/game.module.ts`.
- [x] **Unbounded in-memory limiter maps:** per-process address and username maps have a maximum size and evict entries when full. See `apps/api/src/common/rate-limit.ts`.
- [x] **Browser response headers:** the production Nginx frontend sends content-type, framing, referrer, CSP, and permissions headers. See `apps/web/nginx.conf`.
- [x] **Manufacturing item references:** recipe saves reject unknown item IDs; active recipes also reject disabled inputs and outputs. Supplied byproduct IDs must exist. See `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`.
- [x] **Build and regression checks:** `pnpm typecheck`, `pnpm build`, API Jest (25 suites, 148 tests), and web Vitest (23 tests) passed during this review. The API tests required a writable `--cacheDirectory` because the default sandbox temp cache can fail with `EPERM`.
- [x] **Docker API startup:** fixed the Nest dependency by importing `AuthModule` into `GameModule`; rebuilt API container became healthy and web started. This also prevents a repeat of the `GameGateway` / `TokenService` startup crash.
- [x] **Authentication throttling is process-local:** auth rate-limit buckets and login failure lockouts now live in PostgreSQL (`rate_limit_bucket`, `auth_failure_lockout`) and update atomically in one SQL statement, so all API instances share them and restarts do not clear them. Expired rows are pruned by `CleanupService`. See `apps/api/src/common/auth-throttle.service.ts`, `apps/api/src/modules/auth/auth-rate-limit.guard.ts`, `apps/api/src/modules/auth/auth.service.ts`, and `apps/api/prisma/migrations/20261217090000_auth_throttle_and_manufacturing_recovery/migration.sql`.
- [x] **Proxy IP handling can rate-limit every Docker user as one address:** Express now sets `trust proxy` from `TRUST_PROXY` (default `loopback`; Compose sets `loopback, 172.16.0.0/12` for the Nginx container). Nginx overwrites `X-Forwarded-For` with `$remote_addr` on both `/api/` and `/socket.io`, so direct clients cannot spoof the header. See `apps/api/src/main.ts`, `apps/api/src/config/env.ts`, `docker-compose.yml`, and `apps/web/nginx.conf`.
- [x] **Refresh-token rotation is not atomic:** `AuthService.refresh` now locks the user row, conditionally revokes the session with `updateMany` where `revokedAt` is null and not expired, checks the affected count, and creates the replacement session in the same transaction. Concurrent refreshes cannot both mint descendants. See `apps/api/src/modules/auth/auth.service.ts` and `apps/api/src/modules/auth/token.service.ts`.
- [x] **Refresh does not reject a banned account:** refresh checks `bannedAt` under the user row lock, revokes the session, and rejects with `ACCOUNT_BANNED`. `AdminService.ban` locks the same user row before updating the ban and revoking sessions, so a refresh cannot create a session after the ban. See `apps/api/src/modules/auth/auth.service.ts` and `apps/api/src/modules/admin/admin.service.ts`.
- [x] **Manufacturing can start jobs whose output can never fit a stack:** `start` checks `outputQuantity * batches` against the output item's stack limit (or 1 for a non-stackable item) before consuming inputs. See `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`.
- [x] **Disabling a manufacturing output can strand running jobs:** collection now accepts the snapshotted output item even if it was disabled after the job started. See `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`.
- [x] **Economic values can overflow PostgreSQL `Int`:** added `MAX_MONEY` (2,147,483,647) and checked arithmetic for balances, transaction amounts, single sales, and sell-all totals. Sale calculations reject values outside the safe integer and `Int` range before any write. See `packages/shared/src/constants.ts` and `apps/api/src/modules/game/economy/economy.service.ts`.
- [x] **Manufacturing output/byproduct capacity failures need a recoverable path:** stack constraints are validated at start; a byproduct that does not fit is skipped so the main output still collects; admins cannot lower item stack limits or inventory capacity below a running job's output; and admins can cancel a stranded job with `DELETE /admin/manufacturing/jobs/:playerId` (audited as `MANUFACTURING_JOB_CANCEL`). See `apps/api/src/modules/game/manufacturing/manufacturing.service.ts`, `apps/api/src/modules/game/items/items.service.ts`, `apps/api/src/modules/game/config/game-config.service.ts`, and `apps/api/src/modules/admin/admin-manufacturing.controller.ts`.
- [x] **Confirm production proxy and TLS configuration:** local Compose remains bound to loopback with internal HTTP. `TRUST_PROXY` is explicit and documented; production deployment guidance now requires TLS termination at a trusted proxy, exposing only that proxy, setting `TRUST_PROXY` to its exact IP/CIDR, keeping the API private, and keeping bot-to-API traffic on HTTPS or a protected private network. See `docs/architecture.md` and `docs/constants.md`.

## Open security findings

None.

## Open correctness and robustness findings

None.

## Review notes

- The `.env.docker` file is ignored by Git; the review did not print or copy its contents.
- Current local Compose startup was verified with `docker compose --env-file .env.docker`: database healthy, API healthy after rebuild, web started. The optional Discord bot was not started as part of the verification.
- The build currently emits a Vite warning for a minified frontend bundle larger than 500 kB. This is not a failing build or a security issue.
- The new migration `20261217090000_auth_throttle_and_manufacturing_recovery` must be applied with `prisma migrate deploy` (or `migrate dev`) before running the updated API.

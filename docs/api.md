# API

This file defines the NestJS API contract. The React app is an admin client;
the Discord bot is the player client and calls the bot adapter endpoints. The
API owns validation, game outcomes and database writes. See `game-design.md`
for game rules.

Default host-development URL: `http://127.0.0.1:3000/api/v1`. In Docker the
browser uses the same-origin Nginx proxy at `http://127.0.0.1:8080/api/v1`;
container-to-container calls use `http://api:3000/api/v1`.
Socket.IO path is `/socket.io`, namespace `/game`. The socket handshake is
authenticated, but state synchronization handlers are not implemented.
Format is JSON; times are ISO 8601 UTC strings. Player and user IDs are UUIDs;
item and equipment IDs are stable slugs.

## 1. Rules that apply to every call

| Rule | Value |
|---|---|
| Version | `/api/v1`; breaking changes use `/api/v2`. |
| Auth | Web/admin routes use Bearer access tokens. Bot routes use the configured `BOT_API_SECRET`. |
| Content type | `application/json` |
| Body size | `16kb` max |
| Field names | `camelCase` |
| Unknown body keys | Rejected with `VALIDATION_FAILED` |
| Validation | Shared Zod schemas from `@tycoon/shared` |

Error shape:

```json
{ "code": "VALIDATION_FAILED", "message": "Payload is not valid.", "details": {} }
```

`code` is stable and machine-readable. `message` is for people and can change;
`details` is optional.

## 2. Implemented endpoint groups and reserved contracts

The auth, admin, game management and bot endpoints below are implemented.
`/state`, `/actions` and `/events` are reserved design contracts only; there
are no runtime handlers for them. The Socket.IO gateway currently authenticates
connections but does not implement the documented synchronization events.

Core routes include `GET /health`; `/auth/*`; `/admin/*`; and the secret-
protected `/bot/*` routes. The specific contracts are in §3, §12 and §13.
Do not treat the reserved route designs as available API endpoints.

## 3. Auth

### POST `/auth/guest`

Body: `{ "displayName": "string" }`
Result `201`: Auth result.

### POST `/auth/register`

Body: `{ "username": "string", "password": "string" }`
Result `201`: Auth result.

The username has `USERNAME_MIN` to `USERNAME_MAX` characters: small letters,
digits and `_`. It is unique. A taken username answers `401 UNAUTHENTICATED`
with the same message as a wrong login, so a caller cannot probe which names
exist. The display name starts as the username.

The password has `PASSWORD_MIN` to `PASSWORD_MAX` characters. It must not be the
username, it must not be in the common-password list, and it must not be one
character again and again. A rule break answers `400 VALIDATION_FAILED`.

### POST `/auth/login`

Body: `{ "username": "string", "password": "string" }`
Result `200`: Auth result.

A wrong username and a wrong password give the same answer:
`401 UNAUTHENTICATED`, message "The username or password is not correct."

After `LOGIN_MAX_FAILURES` failed logins for one username, that username is
locked for `LOGIN_LOCKOUT_S` and the answer is `429 RATE_LIMITED` with a
`Retry-After` header. A right password clears the count. Counters and locks are
stored in PostgreSQL with atomic updates, so they are shared by all API
instances and survive restarts.

### POST `/auth/refresh`

Body: none. Reads the `refresh_token` httpOnly cookie.
Result `200`: `{ "accessToken": "…", "expiresIn": 900 }`

### POST `/auth/logout`

Result `204`. Revokes the session row and clears the cookie.

### GET `/auth/me`

Result `200`: `{ "user": { "id", "username", "displayName", "isGuest", "isAdmin" } }`

`username` is `null` for a guest. `isAdmin` is the database flag; see §12.

### Auth result shape

```json
{
  "user": { "id": "uuid", "username": "ann", "displayName": "ann", "isGuest": false, "isAdmin": false },
  "accessToken": "jwt",
  "expiresIn": 900
}
```

The refresh token is only ever in the `refresh_token` cookie. It is never in a
JSON body and never readable by JavaScript.

## 4. State read

### GET `/state` (reserved, not implemented in the MVP)

Result `200`:

```json
{
  "revision": 42,
  "latestSeq": 100,
  "serverTime": "2026-12-09T10:00:00.000Z",
  "state": { }
}
```

- `revision` increases by 1 on every applied action for this player. It is the
  version of the state. A rejected action does not change it.
- `latestSeq` is the `seq` of the newest event. It is not the same number as
  `revision`.
- `state` holds the game data. Its inner shape is defined in the game design,
  not here.
- The client keeps `revision` and sends it as `expectedRevision` on the next
  action. A mismatch returns `409 STALE_REVISION`, and the client re-reads.

Conditional read, to save bandwidth:

```
GET /state
If-None-Match: "42"
→ 304 Not Modified, empty body
```

The `ETag` is the revision in quotes.

## 5. Action submit

### POST `/actions` (reserved, not implemented in the MVP)

This is a command. It carries an action type and a payload. The server decides
what the action means.

Body:

```json
{
  "actionId": "uuid",
  "type": "string",
  "payload": { },
  "expectedRevision": 42
}
```

| Field              | Rule                                                     |
| ------------------ | -------------------------------------------------------- |
| `actionId`         | UUID made by the client. Idempotency key.                |
| `type`             | A value from the action list in the game design.          |
| `payload`          | Object. Each type has its own zod schema.                 |
| `expectedRevision` | The revision the client believes is current.              |

Result `200`:

```json
{
  "actionId": "uuid",
  "revision": 43,
  "latestSeq": 101,
  "state": { },
  "events": [ { "seq": 101, "type": "string", "data": { } } ]
}
```

Result cases:

| Case                              | Status | Code                |
| --------------------------------- | ------ | ------------------- |
| Accepted                          | 200    | —                   |
| Same `actionId` sent twice        | 200    | — (returns the first result) |
| Revision is stale                 | 409    | `STALE_REVISION`    |
| Type or payload not allowed now   | 409    | `ACTION_NOT_ALLOWED` |
| Unknown type                      | 400    | `UNKNOWN_ACTION`    |
| Payload fails its schema          | 400    | `VALIDATION_FAILED` |

`200` means the action was applied. A rule rejection is never a `200`: it is a
`409` (`ACTION_NOT_ALLOWED`) or a `409` (`STALE_REVISION`), and it writes
nothing. After either one, the client reads `GET /state` again.

`revision` increases by exactly 1 per applied action. `latestSeq` is the `seq`
of the newest event. They are different numbers: one event log row is not one
revision.

Idempotency: the api stores `actionId` per player for `ACTION_ID_TTL_HOURS`. A
repeat returns the stored result and changes nothing.

## 6. Event log read

### GET `/events?since=<seq>&limit=<n>` (reserved, not implemented in the MVP)

Result `200`:

```json
{
  "events": [ { "seq": 101, "type": "string", "data": { }, "at": "…" } ],
  "latestSeq": 108,
  "hasMore": false
}
```

Use this to show history, and to catch up when the socket is down. When the
socket is up, catch up with `state:sync` instead (§7). `since` is exclusive.
`limit` default `EVENTS_PAGE_SIZE`, max `EVENTS_PAGE_SIZE_MAX`.

## 7. Socket

The socket carries server pushes. Commands still go over REST, so a command has
one path and one transaction.

Connection:

```js
io("http://127.0.0.1:3000/game", {
  path: "/socket.io",
  auth: { token: accessToken },
  transports: ["websocket"],
});
```

Handshake rules:
- The server reads `handshake.auth.token` and checks the JWT. This part is built.
- On a bad token it emits `error` with `UNAUTHENTICATED`, then disconnects. This
  socket.io version does not let the server pick the close code number, so the
  client must read the `error` event. The web client treats a server close as
  "sign in again".
- A good token joins the room `user:<id>`. The current build does not send a
  `ready` event.

Client → server:

| Event         | Payload                       | Purpose                       | State            |
| ------------- | ----------------------------- | ----------------------------- | ---------------- |
| `state:sync`  | `{ sinceSeq }`                | Ask for missed events         | Not implemented  |
| `ping:client` | `{}`                          | Liveness, every 25 s          | Not implemented  |

Server → client:

| Event          | Payload                                     | State                          |
| -------------- | ------------------------------------------- | ------------------------------ |
| `ready`        | `{ userId, latestSeq }`                     | Not implemented                |
| `state:patch`  | `{ revision, seq, events, state }`           | Not implemented                |
| `state:full`   | `{ revision, seq, state }`                   | Not implemented                |
| `error`        | `{ code, message }`                         | Implemented on handshake failure |

Rules (reserved design; not implemented yet):
- Every push carries `revision` and `seq`. The client applies a push only if
  `revision` is exactly its own revision + 1. Otherwise it resyncs.
- `state:sync` is answered with one `state:patch` when the gap is small enough to
  fit in `EVENTS_PAGE_SIZE_MAX` events. Otherwise it is answered with one
  `state:full`.
- The server pushes to the user's own socket room (`user:<id>`). There is no
  broadcast to other players unless the game design adds it.
- The client sends no payload after the handshake except `state:sync` and
  `ping:client`. There is no ack. The socket never carries a command.
- A push is a copy of the state. The server does not send partial diffs of
  nested objects in version 1.

## 8. Full flow: one action, end to end

```
client            api                       db
  |                |                         |
  | POST /actions  |                         |
  |--------------->|                         |
  |                | auth + zod check        |
  |                | BEGIN                   |
  |                | lock player row --------|
  |                | read state -------------|
  |                | check revision          |
  |                | engine: pure function   |
  |                | write state + event ----|
  |                | insert actionId --------|
  |                | COMMIT                  |
  |<-- 200 result -|                         |
  |                | emit state:patch to user socket
  |<-- state:patch-|                         |
```

The result body and the socket push carry the same `revision`. The client
applies the first one it gets and ignores the second.

## 9. Status codes and error codes

| Status | Codes                                                       |
| ------ | ----------------------------------------------------------- |
| 400    | `VALIDATION_FAILED`, `UNKNOWN_ACTION`, `BAD_JSON`            |
| 401    | `UNAUTHENTICATED`, `TOKEN_EXPIRED`                           |
| 403    | `NOT_ALLOWED`, `ACCOUNT_BANNED`                              |
| 404    | `NOT_FOUND`                                                  |
| 409    | `USERNAME_TAKEN` (defined, no longer emitted), `STALE_REVISION`, `ACTION_NOT_ALLOWED`, `ITEM_EXISTS`, `INSUFFICIENT_FUNDS`, `INSUFFICIENT_ITEMS`, `INVENTORY_FULL`, `ALREADY_OWNED` |
| 429    | `RATE_LIMITED`, `COOLDOWN_ACTIVE`                            |
| 500    | `INTERNAL`                                                   |
| 503    | `UNAVAILABLE`, `DISCORD_UNAVAILABLE`                         |

Exact list and their meanings: `docs/constants.md` §8.

## 10. Rate limits

| Route group   | Limit                            | State |
| ------------- | -------------------------------- | ----- |
| `/auth/*`     | `AUTH_RATE_PER_MIN` per minute per IP | built; shared PostgreSQL store |
| one username  | `LOGIN_MAX_FAILURES`, then locked `LOGIN_LOCKOUT_S` | built; shared PostgreSQL store |
| `/actions`, `/state`, `/events` | Planned limits only; these routes are reserved and do not exist | N/A |
| Socket connect | No connection limiter is implemented | Not built |

A limit hit returns `429` with a `Retry-After` header in seconds.

Every answer also carries `X-Content-Type-Options`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer` and a tight `Content-Security-Policy`. Answers
under `/auth/*` and `/admin/*` carry `Cache-Control: no-store`. A write whose
`Origin` header is not `CORS_ORIGIN` is refused with `403`.

## 11. Versioning and change rules

- Add a field to a response: safe. The client ignores fields it does not know.
- Add a key to a request body only with the matching schema, or the server
  rejects it.
- Remove or rename a field, or change a type: new path version.
- An endpoint or event that this file does not list does not exist. Add it here
  first, then in code, in the same change.

## 12. Admin panel

Auth: the access token must be valid, and `user.is_admin` must be `true` in the
database. The owner of the database sets that flag with SQL. There is no route
that makes an admin. A signed-in user without the flag gets `403 NOT_ALLOWED`.

`user.admin_role` can narrow an admin (`OWNER`, `ADMINISTRATOR`, `MODERATOR`,
`VIEWER`). A row with `is_admin = true` and no role is treated as `OWNER`.
The api checks the role on every write route; read routes allow all four roles.

| Role | Rights |
| --- | --- |
| OWNER | Full access |
| ADMINISTRATOR | Players, items, inventory, economy, mining, manufacturing, equipment, settings, Discord emoji refresh |
| MODERATOR | Inspect players and restrict/unrestrict a player |
| VIEWER | Read-only |

Set the first administrator with:

```
UPDATE "user" SET is_admin = true, admin_role = 'OWNER' WHERE username = 'ann';
```

To make an admin, run this once in PostgreSQL:

```
psql -h 127.0.0.1 -U postgres -d tycoon -c "UPDATE \"user\" SET is_admin = true WHERE username = 'ann';"
```

The flag is read on every admin call, so the new admin does not sign in again.
To remove the right: `SET is_admin = false`.

### GET `/admin/users?query=<text>&limit=<n>`

`query` is a part of the username. Case does not matter. `limit` is `1` to
`ADMIN_SEARCH_LIMIT`, default `ADMIN_SEARCH_LIMIT`.

Result `200`:

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "ann",
      "displayName": "ann",
      "isGuest": false,
      "isAdmin": false,
      "bannedAt": null,
      "lastLoginAt": "2026-12-10T08:00:00.000Z",
      "createdAt": "2026-12-01T08:00:00.000Z"
    }
  ]
}
```

The newest login comes first. A username that matches no user gives `[]`.

### GET `/admin/users/:id`

Result `200`:

```json
{
  "user": { "…": "the fields above, plus banReason" },
  "sessions": [
    {
      "id": "uuid",
      "createdAt": "2026-12-10T08:00:00.000Z",
      "expiresAt": "2026-12-17T08:00:00.000Z",
      "revokedAt": null
    }
  ],
  "actionCount": 0,
  "moderation": [
    {
      "id": "uuid",
      "action": "BAN",
      "reason": "spam",
      "adminUsername": "owner",
      "createdAt": "2026-12-10T09:00:00.000Z"
    }
  ]
}
```

- `sessions` is the login history of the user, newest first, at most
  `ADMIN_SESSION_LIST` rows. A session row is made at each login and each
  refresh.
- `actionCount` counts legacy rows in `action_log`. Current Discord gameplay
  uses game service operations and does not write this action log.
- `moderation` is the ban history of this user.
- An unknown id gives `404 NOT_FOUND`.

### POST `/admin/users/:id/ban`

Body: `{ "reason": "text" }`. `reason` is optional, at most `BAN_REASON_MAX`
characters.

Result `200`: the same body as `GET /admin/users/:id`.

What a ban does:
- Sets `banned_at` and `ban_reason` on the user.
- Revokes every open session of that user at once.
- Writes one row in `moderation_log`.
- The next login answers `403 ACCOUNT_BANNED`.
- Every private route reads the user row, so an access token that was made
  before the ban stops at once with `403 ACCOUNT_BANNED`. The same check stops
  `/auth/me`.

An admin account cannot be banned, and an admin cannot ban their own account:
both answer `403 NOT_ALLOWED`. A second ban of the same user changes nothing and
returns the current state.

### POST `/admin/users/:id/unban`

Body: none. Result `200`: the same body as `GET /admin/users/:id`.

It clears `banned_at` and `ban_reason`, writes one `UNBAN` row in
`moderation_log`, and the user can sign in again. The revoked sessions stay
revoked: the user signs in again with the password.

## 13. AlTycoon game management endpoints

All routes need an admin token (`AdminGuard`); write rights are shown in the
Role column. Responses use the shared types in `packages/shared/src/types`.

### Account and dashboard

| Method | Path | Role | Result |
| --- | --- | --- | --- |
| GET | `/admin/account/me` | any | `{ admin: { id, username, role } }` |
| GET | `/admin/dashboard/overview` | any | `DashboardOverview` (counts, totals, recent rows, health) |
| GET | `/admin/dashboard/analytics` | any | `AnalyticsResponse` (14-day series, item distribution) |
| GET | `/admin/system-analysis/activity` | any | `action` (`MINING` or `EXPLORATION`, default `MINING`), `page`, `pageSize`; `SystemAnalysisView` with summary (actions, players, items, XP, item totals) and paginated activity rows with player names |

### Players

| Method | Path | Role | Body / query |
| --- | --- | --- | --- |
| GET | `/admin/players` | any | `query`, `level`, `registeredFrom`, `registeredTo`, `sortBy` (`balance`,`xp`,`level`,`createdAt`,`lastActiveAt`), `sortDir`, `page`, `pageSize` |
| GET | `/admin/players/:id` | any | profile, inventory, equipment, last 25 transactions, last 10 mining ops |
| GET | `/admin/players/:id/activity` | any | paginated successful mining/exploration timeline; optional `action` (`MINING` or `EXPLORATION`), `page`, `pageSize` |
| PATCH | `/admin/players/:id` | OWNER, ADMINISTRATOR, MODERATOR | `{ username?, displayName?, banned?, reason? }`; MODERATOR may change only `banned`/`reason`; a restriction needs a reason |
| GET | `/admin/players/:id/inventory` | any | `InventoryView` |
| GET | `/admin/players/:id/transactions` | any | paginated `TransactionView` |
| POST | `/admin/players/:id/balance-adjustments` | OWNER, ADMINISTRATOR | `{ amount (non-zero int), reason }` |
| POST | `/admin/players/:id/items` | OWNER, ADMINISTRATOR | `{ itemId, quantity (non-zero int: + grant, - remove), reason }` |

### Items

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/admin/items` | any | query, category, rarity, active, sortBy, sortDir, page, pageSize |
| GET | `/admin/items/:id` | any | one item |
| POST | `/admin/items` | OWNER, ADMINISTRATOR | create; `obtainedFrom` is an array of `MINING` and/or `EXPLORATION`; duplicate id gives `409 ITEM_EXISTS` |
| PATCH | `/admin/items/:id` | OWNER, ADMINISTRATOR | edit metadata including `obtainedFrom`; id is immutable |
| DELETE | `/admin/items/:id` | OWNER, ADMINISTRATOR | soft disable (`isActive=false`); history stays |

### Inventory

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/admin/inventory` | any | query, page, pageSize; rows join player and item |
| GET | `/admin/inventory/history` | any | paginated `ITEM_GRANT`/`ITEM_REMOVE` audit entries; optional `playerId` |

### Economy

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/admin/economy/overview` | any | money supply, generated, removed, averages, recent transactions |
| GET | `/admin/economy/transactions` | any | type, playerId, from, to, page, pageSize |
| GET | `/admin/economy/statistics` | any | totals by type and 14-day daily volume |
| GET | `/admin/economy/config` | any | current `GameSettingsView` |
| PATCH | `/admin/economy/config` | OWNER, ADMINISTRATOR | `{ startingMoney?, sellMultiplier?, shopEnabled?, reason? }` |

### Mines, mining and equipment

A mine is a first-class object. Today one mine (`starter_mine`) is seeded. The
/mines routes manage every mine; `/admin/mining/config` edits the default mine.
See `docs/mining-system.md` for the multi-mine plan.

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/admin/mines` | any | `{ mines: MineView[] }`; each mine has its deposits (`itemId`, `itemName`, `emojiName`, `weight`, `hardness`, `yieldMin`, `yieldMax`) |
| GET | `/admin/mines/:id` | any | one `MineView`; unknown id gives `404 NOT_FOUND` |
| POST | `/admin/mines` | OWNER, ADMINISTRATOR | `{ id, name, description?, depth?, cooldownSeconds?, xpPerRoll?, isActive?, sortOrder?, deposits?, reason? }`; audited as `MINE_CREATE`; duplicate id gives `409 ITEM_EXISTS` |
| PATCH | `/admin/mines/:id` | OWNER, ADMINISTRATOR | any of the create fields with `deposits` (full list, replaces the mine deposits) and `reason?`; audited as `MINE_UPDATE`; disabling the last active mine gives `409 ACTION_NOT_ALLOWED` |
| DELETE | `/admin/mines/:id` | OWNER, ADMINISTRATOR | soft disable; query `reason?`; audited as `MINE_DISABLE`; the last active mine cannot be disabled |
| GET | `/admin/mining/config` | any | default mine: `mineId`, `mineName`, `depth`, `cooldownSeconds`, `miningXp` (XP per roll), `weights` (derived), `deposits`, full item catalog list with `obtainedFrom` |
| PATCH | `/admin/mining/config` | OWNER, ADMINISTRATOR | `{ mineId?, cooldownSeconds?, miningXp?, weights?, deposits?, reason? }`; `weights` keeps existing hardness/yield and adds `MINING` to items above zero; `deposits` sets the full list with `{ itemId, weight, hardness, yieldMin, yieldMax }` |
| GET | `/admin/mining/statistics` | any | total operations, distribution, recent operations; optional `mineId` filter |
| GET | `/admin/exploration/config` | any | cooldown, exploration XP (total per action), weights, full item catalog list with `obtainedFrom` |
| PATCH | `/admin/exploration/config` | OWNER, ADMINISTRATOR | `{ weights?, reason? }`; weights above zero add `EXPLORATION` to the item, missing items lose it |
| GET | `/admin/manufacturing/config` | any | current `ManufacturingConfigView` with the recipe list |
| PATCH | `/admin/manufacturing/config` | OWNER, ADMINISTRATOR | `{ recipes: [{ id, inputItemId, outputItemId, inputQuantity, outputQuantity, durationSeconds, byproductItemId, byproductChancePercent, byproductQuantity, isActive }], reason? }` (replaces the recipe list) |
| DELETE | `/admin/manufacturing/jobs/:playerId` | OWNER, ADMINISTRATOR | cancel a player's running job to recover a job that cannot be collected; writes a `MANUFACTURING_JOB_CANCEL` audit row |
| GET | `/admin/equipment` | any | `{ equipment: EquipmentView[] }` |
| GET | `/admin/equipment/:id` | any | one equipment |
| POST | `/admin/equipment` | OWNER, ADMINISTRATOR | create |
| PATCH | `/admin/equipment/:id` | OWNER, ADMINISTRATOR | edit |
| DELETE | `/admin/equipment/:id` | OWNER, ADMINISTRATOR | soft disable |

### Discord, audit logs and settings

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| GET | `/admin/discord/status` | any | latest status reported by the bot; never the token. `connected` is false when no report arrives within `DISCORD_STATUS_STALE_MS` (90 s) |
| GET | `/admin/discord/commands` | any | slash command definitions |
| GET | `/admin/discord/emojis` | any | emoji mappings from the latest bot report |
| POST | `/admin/discord/emojis/refresh` | OWNER, ADMINISTRATOR | queue a refresh; the bot takes it on its next 30s heartbeat |
| GET | `/admin/audit-logs` | any | action, administratorId, targetId, from, to, page, pageSize |
| GET | `/admin/settings` | any | current `GameSettingsView` |
| PATCH | `/admin/settings` | OWNER, ADMINISTRATOR | any setting field plus optional `reason` |

Every administrative change to money, inventory, items, equipment, mines,
player restriction or configuration writes an `audit_log` row in the same
transaction (`administratorId`, `adminUsername`, `action`, `targetType`,
`targetId`, `metadata`, `reason`, `createdAt`). Cited mine actions are
`MINE_CREATE`, `MINE_UPDATE` and `MINE_DISABLE`. Game error codes in §9 also apply here:
`ITEM_EXISTS`, `INSUFFICIENT_FUNDS`, `INSUFFICIENT_ITEMS`, `INVENTORY_FULL`,
`ALREADY_OWNED`, `COOLDOWN_ACTIVE`, `DISCORD_UNAVAILABLE`.

### Discord bot API (`/bot/*`, server-to-server)

The separate `apps/discord-bot` app calls these routes. Every route needs
`Authorization: Bearer <BOT_API_SECRET>`. If `BOT_API_SECRET` is not set in
`apps/api/.env`, the routes answer `503 UNAVAILABLE`. A wrong or missing secret
answers `401 UNAUTHENTICATED`. The routes call the same game services as every
other caller and validate all input with shared zod schemas.

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| POST | `/bot/players/start` | `{ discordId, username?, displayName? }` | find or create the global account; returns `{ profile, created }` |
| GET | `/bot/players/:discordId` | — | player profile; banned players get `ACCOUNT_BANNED` |
| POST | `/bot/players/:discordId/mine` | — | one mining operation in the default active mine; returns `MiningResult` (`mineId`, `mineName`, `items`, `quantity`, `failedSwings`, XP/level and cooldown fields). A swing on ore harder than the equipped pickaxe power fails and adds nothing |
| POST | `/bot/players/:discordId/explore` | — | one exploration: makes 10 weighted rolls on active items whose `obtainedFrom` includes `EXPLORATION`, uses the `EXPLORATION` cooldown, returns `ExplorationResult` |
| GET | `/bot/players/:discordId/manufacturing` | — | `ManufacturingStatusView`: recipe list with item names and the player's job, if one exists |
| POST | `/bot/players/:discordId/manufacturing/start` | `{ recipeId, quantity? }` | consume the total input and start one job for `quantity` batches; `ManufacturingStatusView` |
| POST | `/bot/players/:discordId/manufacturing/collect` | — | collect a ready job; `ManufacturingCollectResult` with `output` item/quantity and `byproduct` item/quantity or `null` (byproduct is rolled once per batch; a byproduct that does not fit is skipped) |
| GET | `/bot/players/:discordId/inventory` | — | inventory and capacity |
| POST | `/bot/players/:discordId/inventory/upgrade` | — | buy the next capacity upgrade; atomically consumes its money and materials and returns new capacity and next upgrade costs |
| POST | `/bot/players/:discordId/sell` | `{ itemId?, quantity? }` | sell one item stack, or all items when `itemId` is omitted |
| GET | `/bot/shop` | — | `{ enabled, equipment }` |
| POST | `/bot/players/:discordId/shop/buy` | `{ equipmentId }` | buy and equip a pickaxe |
| POST | `/bot/players/:discordId/equipment/equip` | `{ equipmentId }` | equip an owned pickaxe |
| GET | `/bot/leaderboard` | `sortBy`, `limit` | `{ players }` |
| POST | `/bot/status` | `BotStatusReport` | bot heartbeat/status report; returns `{ refreshEmojis }` |





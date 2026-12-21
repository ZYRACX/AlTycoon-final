# Constants

One source of truth. When you add a value here, add it to
`packages/shared/src/constants.ts` with the same name. Never write a number
twice in the code.

Game values that are editable live in `game_config` with defaults in
`packages/shared/src/constants.ts`; the MVP rules are in `docs/game-design.md`.

## 1. Reserved state/action design

The values in this section belong to the reserved `/state`, `/actions` and
`/events` design. That generic action flow is not implemented in the current MVP.

| Name                   | Value      | Meaning                                |
| ---------------------- | ---------- | -------------------------------------- |
| `STATE_REVISION_START` | `0`        | revision of a new state                |
| `ACTION_ID_TTL_HOURS`  | `24`       | how long an `actionId` is remembered    |
| `ACTION_TIMEOUT_MS`    | `5_000`    | transaction timeout for one action     |
| `MAX_PENDING_ACTIONS`  | `3`        | actions a client may have in flight    |
| `ACTION_RATE_PER_S`    | `5`        | accepted actions per second, per user  |
| `ACTION_RATE_BURST`    | `20`       | burst allowance for the same limit     |
| `EVENTS_PAGE_SIZE`     | `50`       | default `limit` on `GET /events`       |
| `EVENTS_PAGE_SIZE_MAX` | `200`      | maximum `limit` on `GET /events`       |

## 2. Request and response limits

| Name              | Value  | Meaning                     |
| ----------------- | ------ | --------------------------- |
| `PAGE_SIZE`       | `20`   | default list page           |
| `PAGE_SIZE_MAX`   | `100`  | maximum accepted page size  |
| `JSON_BODY_LIMIT` | `16kb` | request body limit          |
| `REQUEST_TIMEOUT_MS` | `10_000` | client fetch timeout     |

## 3. Auth and users

| Name                  | Value     | Meaning                     |
| --------------------- | --------- | --------------------------- |
| `ACCESS_TOKEN_TTL_S`  | `900`     | 15 min                      |
| `REFRESH_TOKEN_TTL_S` | `604_800` | 7 days                      |
| `PASSWORD_MIN`        | `8`       |                             |
| `PASSWORD_MAX`        | `72`      |                             |
| `USERNAME_MIN`        | `3`       | login name, small letters   |
| `USERNAME_MAX`        | `20`      |                             |
| `DISPLAY_NAME_MIN`    | `2`       |                             |
| `DISPLAY_NAME_MAX`    | `24`      |                             |
| `GUEST_TTL_DAYS`      | `30`      | guest cleanup age           |
| `SCRYPT_PARAMS`       | `N=131072, r=8, p=1, keyLen=64, saltBytes=16, maxmem=256 MiB` | password hash settings. The OWASP minimum for scrypt |
| `AUTH_RATE_PER_MIN`   | `10`      | auth calls per minute, per address |
| `LOGIN_MAX_FAILURES`  | `10`      | failed logins before a lock |
| `LOGIN_LOCKOUT_S`     | `900`     | how long the lock holds     |
| `SESSION_ABSOLUTE_TTL_S` | `2_592_000` | 30 days. A refresh cannot pass this |
| `SESSION_RETENTION_DAYS` | `30`    | how long an ended session row stays |
| `CLEANUP_INTERVAL_MS` | `3_600_000` | cleanup job period        |
| `REFRESH_COOKIE_NAME` | `refresh_token` | name of the httpOnly refresh cookie |

Password rules (`RegisterSchema`): at least `PASSWORD_MIN` characters, not the
same as the username, not in the common-password list, and not one character
again and again. A login does not apply the list, so a wrong password always
answers `401`.

Admin panel (`docs/api.md` §12):

| Name                  | Value | Meaning                          |
| --------------------- | ----- | -------------------------------- |
| `ADMIN_SEARCH_MIN`    | `1`   | shortest search text             |
| `ADMIN_SEARCH_MAX`    | `24`  | longest search text              |
| `ADMIN_SEARCH_LIMIT`  | `20`  | rows per search                  |
| `ADMIN_SESSION_LIST`  | `20`  | logins and bans shown per user   |
| `BAN_REASON_MAX`      | `200` | longest ban reason               |
| `ADMIN_REASON_MAX`    | `500` | longest admin action reason      |
| `ADMIN_PLAYER_QUERY_MAX` | `64` | longest player/list search text |
| `AUDIT_LOG_PAGE_SIZE` | `25`  | default audit log page size      |
| `AUDIT_METADATA_MAX_BYTES` | `4000` | largest audit metadata payload |

## 4. Database and jobs

| Name                    | Value      | Meaning                          |
| ----------------------- | ---------- | -------------------------------- |
| `DB_POOL_LIMIT`         | `5`        | connections per api instance     |
| `DB_POOL_TIMEOUT_S`     | `10`       | wait for a connection            |
| `DB_STATEMENT_TIMEOUT_S`| `5`        | per-session statement timeout    |
| `DB_RETRY_MAX`          | `2`        | retries on deadlock or `40001`   |
| `JOB_BATCH_SIZE`        | `100`      | rows per job transaction         |

## 5. Timeouts and client behavior

| Name                        | Value   | Meaning                          |
| --------------------------- | ------- | -------------------------------- |
| `SOCKET_CLOSE_UNAUTHENTICATED` | `4401` | intended close code after a failed handshake; the server sends `error` then disconnects |
| `SOCKET_RECONNECT_TRIES`    | `5`     | client reconnect attempts        |
| `SOCKET_RECONNECT_DELAY_MS` | `1_000` | first delay, doubles to 10 s cap |
| `SOCKET_PING_MS`            | `25_000`| client liveness ping             |
| `QUERY_STALE_MS`            | `10_000`| TanStack Query stale time        |
| `QUERY_RETRY`               | `1`     | query retries                    |
| `TOAST_MS`                  | `4_000` | error toast life                 |
| `HEALTH_TIMEOUT_MS`         | `2_000` | health probe timeout             |

## 6. Network and paths

| Name                 | Value                    |
| -------------------- | ------------------------ |
| `WEB_PORT`           | `5173`                   |
| `API_PORT`           | `3000`                   |
| `API_PREFIX`         | `/api/v1`                |
| `SOCKET_PATH`        | `/socket.io`             |
| `SOCKET_NAMESPACE`   | `/game`                  |
| `SOCKET_ROOM_PREFIX` | `user:`                  |
| `DEV_WEB_ORIGIN`     | `http://127.0.0.1:5173`  |

## 7. Environment variables

Api (`apps/api/.env`):

| Variable              | Example                          | Notes   |
| --------------------- | -------------------------------- | ------- |
| `NODE_ENV`            | `development`                    |         |
| `API_PORT`            | `3000`                           |         |
| `API_HOST`            | `127.0.0.1`                      | set to `0.0.0.0` inside the API container |
| `DATABASE_URL`        | `postgresql://…@127.0.0.1:5432/tycoon` | secret |
| `JWT_ACCESS_SECRET`   | 32+ random bytes                 | secret  |
| `JWT_REFRESH_SECRET`  | 32+ random bytes                 | secret  |
| `CORS_ORIGIN`         | `http://127.0.0.1:5173`          |         |
| `TRUST_PROXY`         | `loopback`                       | Express trust-proxy value; only these proxies may set `X-Forwarded-For`. Compose uses `loopback, 172.16.0.0/12` |
| `LOG_LEVEL`           | `debug`                          |         |
| `BOT_API_SECRET`      | 32+ random bytes; empty = bot routes off | secret |

Discord bot (`apps/discord-bot/.env`):

| Variable              | Example                          | Notes   |
| --------------------- | -------------------------------- | ------- |
| `DISCORD_BOT_TOKEN`   | required to start the bot        | secret  |
| `DISCORD_APPLICATION_ID` | numeric application id; optional |      |
| `API_URL`             | `http://127.0.0.1:3000` on host; `http://api:3000` in Compose |         |
| `BOT_API_SECRET`      | same value as in `apps/api/.env` | secret  |

Web (`apps/web/.env`):

| Variable           | Example                 | Notes                     |
| ------------------ | ----------------------- | ------------------------- |
| `VITE_API_URL`     | unset by default; the example file sets `http://127.0.0.1:3000`. Unset uses the browser origin | public, do not put secrets |
| `VITE_SOCKET_PATH` | `/socket.io`            |                           |

## 8. Error codes

| Code                 | HTTP | When                                |
| -------------------- | ---- | ----------------------------------- |
| `VALIDATION_FAILED`  | 400  | zod parse error                     |
| `UNKNOWN_ACTION`     | 400  | action `type` is not in the design  |
| `BAD_JSON`           | 400  | body is not JSON                    |
| `UNAUTHENTICATED`    | 401  | no token or wrong credentials        |
| `TOKEN_EXPIRED`      | 401  | expired access token                |
| `NOT_ALLOWED`        | 403  | user may not do this                |
| `NOT_FOUND`          | 404  | missing record                      |
| `USERNAME_TAKEN`     | 409  | defined; registration now answers `401 UNAUTHENTICATED` |
| `ACCOUNT_BANNED`     | 403  | the account is banned, no login     |
| `STALE_REVISION`     | 409  | `expectedRevision` is not current   |
| `ACTION_NOT_ALLOWED` | 409  | rules reject the action now         |
| `RATE_LIMITED`       | 429  | limit hit                           |
| `INTERNAL`           | 500  | unexpected                          |
| `UNAVAILABLE`        | 503  | database timeout or overload        |
| `ITEM_EXISTS`        | 409  | duplicate item or equipment id      |
| `INSUFFICIENT_FUNDS` | 409  | balance would go below zero         |
| `INSUFFICIENT_ITEMS` | 409  | not enough items to remove or sell  |
| `INVENTORY_FULL`     | 409  | capacity or stack limit reached     |
| `ALREADY_OWNED`      | 409  | equipment already owned             |
| `COOLDOWN_ACTIVE`    | 429  | action cooldown is still running    |
| `DISCORD_UNAVAILABLE`| 503  | reserved; not emitted by the separate bot app |

## 9. AlTycoon constants

| Name | Value | Meaning |
| --- | --- | --- |
| `STARTING_MONEY` / `STARTING_LEVEL` / `STARTING_XP` | `100` / `1` / `0` | new player defaults |
| `MINING_COOLDOWN_S` | `30` | default mine cooldown |
| `MINING_ROLLS` | `10` | weighted swings per mining operation |
| `MINING_XP` | `10` | default XP per mining roll; one operation has 10 rolls |
| `DEFAULT_MINE_ID` | `starter_mine` | id of the first seeded mine |
| `DEFAULT_MINE_NAME` | `Starter Mine` | name of the first seeded mine |
| `DEFAULT_MINE_DESCRIPTION` | text | description of the first seeded mine |
| `DEFAULT_MINE_DEPOSITS` | stone 35 (1.0, 1-2), coal 25 (1.0, 1-2), copper_ore 15 (1.0, 1), iron_ore 10 (1.2, 1), cobalt_ore 5 (1.5, 1), gold_ore 7 (2.0, 1), diamond 3 (3.0, 1) | fallback deposit list (item, weight, hardness, yield range) used in `packages/shared` |
| `MAX_MINE_DEPOSITS` | `100` | most deposits in one mine |
| `MAX_MINING_WEIGHTS` | `100` | most resource weights in the exploration config |
| `MINE_ID_MAX` | `32` | longest mine id |
| `MINE_NAME_MAX` | `80` | longest mine name |
| `MINE_DESCRIPTION_MAX` | `500` | longest mine description |
| `MINE_DEPTH_MIN` / `MINE_DEPTH_MAX` | `1` / `1000` | mine depth range |
| `MINE_SORT_ORDER_MAX` | `10000` | largest mine sort order (default order for multi-mine) |
| `MINE_WEIGHT_MAX` | `1000000` | largest deposit weight |
| `MINE_HARDNESS_MIN` / `MINE_HARDNESS_MAX` | `0.1` / `100` | deposit hardness range; same scale as pickaxe power |
| `MINE_DEPOSIT_WEIGHT_DEFAULT` | `10` | weight for a deposit added from the Items page |
| `MINE_DEPOSIT_HARDNESS_DEFAULT` | `1` | hardness for a new deposit |
| `MINE_DEPOSIT_YIELD_MIN_DEFAULT` / `MINE_DEPOSIT_YIELD_MAX_DEFAULT` | `1` / `1` | yield range for a new deposit |
| `XP_PER_LEVEL_BASE` | `100` | required XP = base × current level |
| `INVENTORY_CAPACITY` | `100` | default total units |
| `INVENTORY_CAPACITY_UPGRADES` | `+50 for $500 + 25 Scrap Metal; +50 for $1,500 + 25 Iron Ore; +100 for $5,000 + 20 Copper Bars` | three personal inventory capacity upgrades |
| `SELL_MULTIPLIER` | `1` | default item selling multiplier |
| `DEFAULT_EQUIPMENT_ID` | `wooden_pickaxe` | starter pickaxe |
| `LEADERBOARD_SIZE` | `10` | rows on the Discord leaderboard |
| `PLAYER_ACTIVE_WINDOW_DAYS` | `7` | dashboard active player window |
| `ANALYTICS_DAYS` | `14` | dashboard trend window |
| `DISCORD_EMOJI_CACHE_TTL_MS` | `300000` | application emoji cache TTL |
| `DISCORD_ERROR_LIMIT` | `20` | recent Discord errors kept in memory |
| `DISCORD_SELL_AUTOCOMPLETE_LIMIT` | `25` | most autocomplete choices returned |
| `DISCORD_STATUS_HEARTBEAT_MS` | `30000` | bot status report and refresh-request interval |
| `DISCORD_STATUS_STALE_MS` | `90000` | no report for this long = bot shown as disconnected |
| `DISCORD_COMMANDS` | `start`, `profile`, `mine`, `explore`, `manufacture`, `inventory`, `sell`, `shop`, `leaderboard`, `status` | slash commands shown on the admin page |
| `ADMIN_ROLES` | `OWNER`, `ADMINISTRATOR`, `MODERATOR`, `VIEWER` | admin roles |
| `GAME_SETTING_KEYS` | `starting_money`, `mining_cooldown_seconds`, `mining_xp`, `xp_per_level_base`, `inventory_capacity`, `sell_multiplier`, `shop_enabled` | config keys; mining cooldown/XP are mapped to the default mine. `mining_weights` is a legacy key |
| `GAME_SETTING_DEFAULTS` | values from `STARTING_MONEY` .. `SELL_MULTIPLIER`, `shopEnabled: true` | fallback settings when a `game_config` row is missing |
| `EXPLORATION_COOLDOWN_S` | `60` | default exploration cooldown |
| `EXPLORATION_XP` | `10` | XP per exploration roll; one exploration has 10 rolls |
| `EXPLORATION_ROLLS` | `10` | weighted rolls per exploration |
| `EXPLORATION_WEIGHTS_KEY` | `exploration_weights` | `game_config` key for exploration weights |
| `DEFAULT_EXPLORATION_WEIGHTS` | stone 20, scrap_metal 50, shattered_glass 30, broken_bulb 20 | initial exploration weights when no saved list exists |
| `DEFAULT_SYSTEM_ITEM_WEIGHT` | `10` | weight an item gets when a system is added to its `obtainedFrom` |
| `MANUFACTURING_CONFIG_KEY` | `manufacturing_config` | `game_config` key for manufacturing |
| `MANUFACTURING_DEFAULT_RECIPES` | `pure_iron` (60 s, 25% coal), `pure_copper` (90 s, 20% coal), `pure_gold` (120 s, 10% coal) | default manufacturing recipes |
| `MANUFACTURING_RECIPES_MAX` | `50` | most recipes in the config |
| `MANUFACTURING_RECIPE_ID_MAX` | `32` | longest recipe id |
| `MANUFACTURING_DURATION_S_MIN` | `1` | shortest accepted manufacturing duration |
| `MANUFACTURING_DURATION_S_MAX` | `86400` | longest accepted manufacturing duration |
| `MANUFACTURING_QUANTITY_MAX` | `1000` | largest accepted batch quantity |
| `MAX_ITEM_QUANTITY` | `1000000` | largest item quantity in admin and sell inputs |
| `ITEM_ID_MIN` / `ITEM_ID_MAX` | `2` / `32` | item and equipment id length |
| `ITEM_NAME_MAX` | `80` | item and equipment name length |
| `ITEM_DESCRIPTION_MAX` | `500` | item and equipment description length |
| `ITEM_EMOJI_NAME_MAX` | `64` | emoji name length |
| `ITEM_MAX_STACK_MAX` | `1000000` | largest configured stack |
| `ITEM_PRICE_MAX` | `1000000000` | largest item price and admin balance amount |
| `MAX_MONEY` | `2147483647` | PostgreSQL Int maximum for balances, transactions and sale totals |
| `EQUIPMENT_MULTIPLIER_MIN` / `EQUIPMENT_MULTIPLIER_MAX` | `0.1` / `100` | pickaxe power range (breaks ore when power >= ore hardness) |
| `EQUIPMENT_LEVEL_MAX` | `10000` | largest required level |
| `ITEM_CATEGORIES` | `RESOURCE`, `MATERIAL`, `TOOL`, `MISC` | item categories |
| `ITEM_SOURCES` | `MINING`, `EXPLORATION` | systems that can give an item; an item can have both |
| `ITEM_RARITIES` | `COMMON`, `UNCOMMON`, `RARE`, `VERY_RARE`, `LEGENDARY` | item rarities |
| `TRANSACTION_TYPES` | `REGISTRATION`, `SELL`, `PURCHASE`, `ADMIN_ADJUSTMENT` | transaction types |
| `AUDIT_ACTIONS` | `BALANCE_ADJUSTMENT`, `ITEM_GRANT`, `ITEM_REMOVE`, `ITEM_CREATE`, `ITEM_UPDATE`, `ITEM_DISABLE`, `PLAYER_RESTRICT`, `PLAYER_UNRESTRICT`, `PLAYER_UPDATE`, `EQUIPMENT_CREATE`, `EQUIPMENT_UPDATE`, `EQUIPMENT_DISABLE`, `CONFIG_UPDATE`, `ADMIN_ACCOUNT_CHANGE`, `MANUFACTURING_JOB_CANCEL`, `MINE_CREATE`, `MINE_UPDATE`, `MINE_DISABLE` | audit log actions |
| `ITEM_EMOJIS` | mapping from `stone`, `coal`, `copper_ore`, `cobalt_ore`, `iron_ore`, `gold_ore`, `diamond`, `iron_bar`, `copper_bar`, `gold_bar`, `scrap_metal`, `shattered_glass`, `broken_bulb` to emoji names | game item to emoji name |
| `EQUIPMENT_EMOJIS` | mapping from the five pickaxe ids to emoji names | equipment to emoji name |
| `FALLBACK_EMOJIS` | Unicode fallback for every name in `ITEM_EMOJIS` and `EQUIPMENT_EMOJIS` | plain emoji when a custom emoji is missing |

## 10. Naming conventions

- Constants: `SCREAMING_SNAKE_CASE`. Grouped values use one `as const` object.
- Database: `snake_case` tables and columns.
- API JSON: `camelCase` fields.
- Socket events: `resource:action`, lower camel after the colon.
- React components: `PascalCase` files. Hooks: `useThing.ts`.
- Zod schemas: `ThingSchema`. Types: `Thing`.

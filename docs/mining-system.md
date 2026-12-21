# Mining system and multi-mine future plan

This document describes the mining rework and the plan for more mines. It is
the reference for the `system-rework/mining-system` change.

## 1. Current design: one mine

Mining is no longer a pickaxe multiplier on a flat loot list. A **mine** is a
first-class game object with its own ore deposits, cooldown and XP.

- The game seeds exactly one mine: `starter_mine` (Starter Mine, depth 1).
- `MiningService.mine` uses the first active mine in `sortOrder` order when no
  mine id is given. `/mine` and `/bot/players/:discordId/mine` use that default.
- Every ore deposit has a `weight` (chance), `hardness` (minimum pickaxe power)
  and a `yieldMin`/`yieldMax` range. A roll picks a deposit by weight. If the
  equipped pickaxe power (`miningMultiplier`, default 1.0) is below the ore
  hardness, the swing fails and gives nothing. Otherwise the swing gives units
  in the yield range. Pickaxes no longer multiply yield; they unlock harder
  ore.
- One operation has `MINING_ROLLS` (10) rolls and gives
  `mine.xpPerRoll × 10` XP. It uses `mine.cooldownSeconds` on the per-player
  `MINING` cooldown row.
- Each `mining_operation` row stores the `mine_id`, so statistics can be
  filtered per mine now (`GET /admin/mining/statistics?mineId=`).

Data model (see `docs/database.md`):

- `mine`: `id`, `name`, `description`, `depth`, `cooldown_seconds`,
  `xp_per_roll`, `is_active`, `sort_order`, timestamps.
- `mine_deposit`: `mine_id`, `item_id`, `weight`, `hardness`, `yield_min`,
  `yield_max`. Unique `(mine_id, item_id)`.
- `item.obtained_from` keeps `MINING` for items that are in a deposit of an
  active mine. Saving a deposit list, or changing `obtainedFrom` on the Items
  page, keeps both sides in sync.

Admin API (full details in `docs/api.md` §13):

- `GET/PATCH /admin/mining/config` edits the default mine (existing screen).
  It accepts `weights` or a full `deposits` list with hardness and yield range.
- `GET /admin/mines`, `GET /admin/mines/:id`, `POST /admin/mines`,
  `PATCH /admin/mines/:id`, `DELETE /admin/mines/:id` manage every mine.

Guards:

- The last active mine cannot be disabled (`ACTION_NOT_ALLOWED`).
- An unknown or inactive mine id on a mining action answers `NOT_FOUND`.
- A mine with no active or weighted deposit answers `ACTION_NOT_ALLOWED`.

## 2. Extension points already in place

The code is ready for more mines without a shape change:

| Area | Current | Extension point |
| --- | --- | --- |
| Table | `mine`, `mine_deposit` | Add rows. Each mine owns its deposits, cooldown, XP and depth. |
| Mining action | `MiningService.mine(playerId, now, rng, mineId?)` | Pass a mine id from the player command. |
| Mine lookup | `MineService.resolveActiveMine(mineId)` | One place decides which mine an action uses. |
| Admin API | `/admin/mines` list, get, create, update, disable | Same routes serve N mines. |
| History | `mining_operation.mine_id` | Per-mine counts and totals with the existing index. |
| Audit | `MINE_CREATE`, `MINE_UPDATE`, `MINE_DISABLE` | Every mine change is in `audit_log`. |
| Items | `item.obtained_from` and deposit sync | New mine ores are normal catalog items. |

## 3. Future plan: multiple mines

### Phase 1 - foundation (done in this change)

- `mine` and `mine_deposit` tables, migration `mining_mine_system`.
- Seeded `starter_mine` from the old `mining_weights` and mining settings.
- Hardness/yield mining rules and pickaxe power.
- Admin mine endpoints with audit actions and the last-active-mine guard.
- This document and updates to `game-design.md`, `api.md`, `database.md`,
  `constants.md`, `backend-database.md` and `roadmap.md`.

### Phase 2 - player mine choice

- Add optional `mineId` to the bot mine request and Discord command:
  `/mine mine:<id>` (plus `!mine <id>`), defaulting to the first active mine.
- Add a `/mines` (or `/mine list`) view: active mines, depth, cooldown, XP,
  ore preview (name and hardness only; no hidden weights).
- Add mine autocomplete from `GET /bot/mines` (new route) with the same public
  mine view.
- Decide the cooldown rule: shared per-player `MINING` cooldown (current) or a
  row per `(playerId, mineId)`. If per mine is chosen, extend the `cooldown`
  model and `CooldownsService` in one migration.
- Optional gate: a `required_level` column on `mine` (and/or on a deposit) so a
  mine opens at a level. Refuse with `ACTION_NOT_ALLOWED` and a clear message.

### Phase 3 - admin mine management screen

- Add an admin "Mines" section that lists all mines and edits one mine:
  name, description, depth, `isActive`, `sortOrder`, cooldown, XP per roll and
  the deposit table (item, weight, hardness, yield min/max).
- It calls the existing `/admin/mines` routes. The existing Mining screen keeps
  the default mine summary until then.
- Add per-mine statistics filters on `GET /admin/mining/statistics?mineId=`.
- Show the mine name in mining history and system analysis where useful.

### Phase 4 - tycoon mechanics (only if the game design asks for it)

- Mine unlocking, purchase or upkeep cost, worker assignment and automation.
- Ore depletion, respawn timers or depth layers: add a column to `mine_deposit`
  and a new write in the same transaction as the mine action.
- Multiple cooldowns per mine, guild or server limits if those become game
  rules.

Rules for future changes:

- Add new game numbers to `docs/constants.md` and `packages/shared` first.
- Add or change a column with a new migration, never by editing an old one.
- Keep the server as the only place that decides hardness, yield and XP.
- Update the shared Zod schemas and views with the API shape in the same
  change.

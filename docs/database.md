# Database

AlTycoon uses PostgreSQL 18 through Prisma in `apps/api`. PostgreSQL can run as
the existing local Windows service or in the full Docker Compose stack. The
Docker stack uses its own persistent named volume and starts a migration job
before the API; see `docs/README.md`.

This file describes the Prisma schema and migration history. Current player
gameplay is stored in the AlTycoon game tables added by migration
`20261215072131_game_foundation` and later game migrations (`manufacturing_system`,
`manufacturing_recipes`, `add_cobalt_ore`).
## 1. Storage rules

These rules apply to every table, now and later.

| Rule        | Value                                                       |
| ----------- | ----------------------------------------------------------- |
| Names       | table `snake_case` singular; Prisma model `PascalCase` with `@@map` |
| Primary key | `id uuid` default `gen_random_uuid()`                       |
| Time        | `timestamptz`, stored in UTC, ISO 8601 on the wire           |
| Timestamps  | every table has `created_at` and `updated_at`                |
| Enum        | a Postgres enum for a fixed set; never free text             |
| Deletes     | `on delete cascade` for owned rows; soft delete only if the game needs history |
| Secrets     | hash only. No plain-text token, password, or hidden game value in a client-readable column |

## 2. Implemented account and game storage

The Prisma schema contains account/session tables, legacy action-plumbing
models, moderation history, and the current game models. The current game
runtime persists player profiles, inventory, equipment ownership, transactions,
statistics, editable configuration, audit history, cooldowns and mining logs.

The `action_log` model is present for a future generic action API, but `/state`,
`/actions`, and `/events` are reserved contracts and are not the current game
write path. Do not infer that a table/model is in active runtime use merely
because it exists in the Prisma schema.

The schema and applied migrations are authoritative. This document explains
the important storage relationships; update it with each schema migration.
## 3. AlTycoon game tables (migration `game_foundation`)

Every table below has `created_at` and `updated_at` (`timestamptz`) unless noted.
Item and equipment IDs are stable slugs (`varchar(64)`) so the item registry and
emoji mapping use names like `iron_ore`, not generated UUIDs.

### player

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| discord_id | text | unique. One global account per Discord user |
| username | text null | Discord username |
| display_name | text | default `''` |
| money | int | default 100, never negative in service code |
| xp | int | default 0 |
| level | int | default 1 |
| current_equipment_id | varchar(64) null | fk equipment, `on delete set null` |
| inventory_capacity_bonus | int | default 0; personal capacity added to configured base |
| inventory_upgrade_level | int | default 0; number of purchased capacity upgrades |
| banned_at | timestamptz null | restriction flag |
| ban_reason | text null | |
| last_active_at | timestamptz null | activity window for dashboard |

Indexes: unique `discord_id`, `level`, `money`, `created_at`, `last_active_at`.

### item

| Column | Type | Notes |
| --- | --- | --- |
| id | varchar(64) pk | slug, e.g. `iron_ore` |
| name | text | |
| description | text | default `''` |
| category | enum `ItemCategory` | `RESOURCE`, `MATERIAL`, `TOOL`, `MISC` |
| rarity | enum `ItemRarity` | `COMMON` .. `LEGENDARY` |
| sell_price, buy_price | int | default 0 |
| emoji_name | text | application emoji name, never a Discord ID |
| stackable | boolean | default true |
| max_stack | int | default 9999 |
| is_active | boolean | default true; delete is a soft disable |

Indexes: `category`, `rarity`, `is_active`.

### inventory

`id uuid pk`, `player_id uuid fk cascade`, `item_id varchar(64) fk restrict`,
`quantity int default 0`. Unique `(player_id, item_id)`. Index `item_id`.

### equipment

`id varchar(64) pk`, `name`, `description`, `price int`, `mining_multiplier float`,
`required_level int default 1`, `is_active boolean default true`. Index `is_active`.

### player_equipment

`id uuid pk`, `player_id fk cascade`, `equipment_id fk restrict`,
`acquired_at timestamptz`. Unique `(player_id, equipment_id)`. Index `player_id`.

### transaction

`id uuid pk`, `player_id fk cascade`, `type enum TransactionType`
(`REGISTRATION`, `SELL`, `PURCHASE`, `ADMIN_ADJUSTMENT`), `amount int` (signed),
`balance_after int`, `description text`. Indexes: `(player_id, created_at)`,
`(type, created_at)`, `created_at`.

### player_stats

`player_id uuid pk fk cascade`, `total_mined`, `total_items_collected`,
`total_money_earned`, `total_money_spent` (all int default 0).

### game_config

`id uuid pk`, `key text unique`, `value jsonb`. Settings keys are in
`GAME_SETTING_KEYS` plus `exploration_weights` and `manufacturing_config`.
`mining_weights` is a legacy key from earlier migrations; the runtime no
longer reads it. The mine tables below hold the ore lists.

### audit_log

Append-only administrative history. `id uuid pk`, `administrator_id uuid`,
`admin_username text`, `action enum AuditAction`, `target_type text null`,
`target_id text null`, `metadata jsonb null`, `reason text null`. No foreign key
to user, so history survives account deletion. Indexes: `created_at`,
`(administrator_id, created_at)`, `(action, created_at)`, `(target_id, created_at)`.

### cooldown

`id uuid pk`, `player_id fk cascade`, `action enum CooldownAction` (`MINING`,
`EXPLORATION`), `expires_at timestamptz`. Unique `(player_id, action)`. Index
`expires_at`.

### mine and mine_deposit (migration `mining_mine_system`)

A mine holds its own cooldown, XP per roll and ore list. The migration seeds
one mine, `starter_mine`, from the old `mining_weights` and mining settings.
The schema supports more mines; see `docs/mining-system.md`.

| mine column | Type | Notes |
| --- | --- | --- |
| id | varchar(64) pk | slug, e.g. `starter_mine` |
| name | text | mine name |
| description | text | default `''` |
| depth | int | default 1 |
| cooldown_seconds | int | default 30 |
| xp_per_roll | int | default 10; one operation has 10 rolls |
| is_active | boolean | default true; last active mine cannot be disabled |
| sort_order | int | default 0; order for the default mine lookup |

Index: `is_active`.

| mine_deposit column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| mine_id | varchar(64) fk mine cascade | |
| item_id | varchar(64) fk item restrict | |
| weight | int | default 10; chance on a roll |
| hardness | double precision | default 1; minimum pickaxe power that breaks the ore |
| yield_min, yield_max | int | default 1; units from one successful swing |

Unique `(mine_id, item_id)`. Index `item_id`. The migration sets hardness per
ore (stone, coal, copper_ore 1.0; iron_ore 1.2; cobalt_ore 1.5; gold_ore 2.0;
diamond 3.0) and keeps the saved `mining_weights` values; a fallback list is
used when no weights exist.

### mining_operation

`id uuid pk`, `player_id fk cascade`, `mine_id varchar(64) null fk mine set
null`, `item_id fk restrict`, `quantity int`, `xp int`. Indexes:
`(player_id, created_at)`, `created_at`, `item_id`, `(mine_id, created_at)`.
Existing rows are backfilled to `starter_mine`.

### player_activity_log (migration `player_activity_log`)

One append-only row per successful mining or exploration action. Stores
`id uuid pk`, `player_id uuid fk cascade`, `action varchar(16)` (`MINING` or
`PlayerActivityAction` enum (`MINING`, `EXPLORATION`), `items jsonb` (snapshotted item ID/name/emoji and quantity), and
`xp int`. Indexes: `(player_id, created_at)`, `(action, created_at)`. This
provides a durable timeline and per-item totals independent of inventory changes.
Existing history before this migration remains in mining_operation; new activity
is logged after the migration is applied.

### manufacturing_job (migrations `manufacturing_system`, `manufacturing_recipes`)

One active manufacturing job per player. The job stores a copy of the recipe
it started with, so later admin changes do not alter a running job.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid pk | |
| player_id | uuid | unique, fk player, `on delete cascade` |
| recipe_id | varchar(64) | recipe id at start, for example `pure_iron` |
| batches | int | number of batches, default 1 |
| input_item_id | varchar(64) | fk item, `on delete restrict` |
| input_quantity | int | total input consumed at start |
| output_item_id | varchar(64) | fk item, `on delete restrict` |
| output_quantity | int | total output on collect |
| byproduct_item_id | varchar(64) null | fk item, `on delete set null` |
| byproduct_chance_percent | int | 0 to 100 per batch |
| byproduct_quantity | int | units per successful batch roll |
| started_at, ready_at | timestamptz | ready_at = started_at + time × batches |

The `manufacturing_system` migration seeded the old single-recipe
`manufacturing_config`. The `manufacturing_recipes` migration adds `recipe_id`
and `batches`, adds the `copper_bar` item, and converts `manufacturing_config`
to `{ "recipes": [...] }` with `pure_iron`, `pure_copper` and `pure_gold`
(keeping old Iron Ore values in `pure_iron`).

### cobalt_ore (migration `add_cobalt_ore`)

The `add_cobalt_ore` migration adds the active Resource item `cobalt_ore`
(Cobalt Ore, RARE, sell 50, buy 100, emoji `cobalt_ore`, max stack 9999) and
adds `cobalt_ore: 5` to `mining_weights` when that key is missing. Existing
weights are kept, so a database seeded by `game_foundation` (stone 40) ends
with stone 40 and cobalt_ore 5 after this migration.

### Exploration (migration `exploration_system`)

The `exploration_system` migration adds `EXPLORATION` to the `CooldownAction`
enum, adds the scrap items `scrap_metal` (Scrap Metal), `shattered_glass`
(Shattered Glass) and `broken_bulb` (Broken Bulb) as active `MATERIAL` items
with sell prices 8, 4 and 3, and seeds `exploration_weights` in `game_config`
with `{ "scrap_metal": 50, "shattered_glass": 30, "broken_bulb": 20 }` using
`ON CONFLICT DO NOTHING` so existing admin edits are kept.

### item obtained_from (migration `item_obtained_from`)

The `item_obtained_from` migration adds the enum `ItemSource` (`MINING`,
`EXPLORATION`) and the column `item.obtained_from ItemSource[]` with an empty
default. An item can contain both values. The migration fills the column from
positive weights in `mining_weights` and `exploration_weights`, and adds
`stone` to exploration with weight 20 when it is missing. Saving a system
weight list or an item's `obtainedFrom` updates the other side in the same
transaction.

### session change

Migration `20261210082234_session_started_at` adds `session.started_at`
(`timestamptz`, default now). Refresh carries the first login time over, so a
session chain stops at `SESSION_ABSOLUTE_TTL_S`.

### user change

`user.admin_role enum AdminRole null` was added. `user.is_admin` remains the gate;
a row with `is_admin = true` and no role is treated as `OWNER`.

### Seed data

The migrations insert the starter resources/materials (including `copper_bar`
and `cobalt_ore`), the five pickaxes and the default `game_config` rows with
`ON CONFLICT DO NOTHING`, so existing admin edits and data are preserved.

## 4. Migration rules

- One migration per logical change, named in `snake_case`:
  a descriptive `snake_case` name.
- Never edit an applied migration. Add a new one.
- A new column is nullable, has a default, or is backfilled in the same
  migration.
- Add the index in the same migration as the column that needs it.
- Never drop a column that the running code still reads or writes.

## 5. Query rules

- `select` only the fields the response needs. No deep `include`.
- Every `where` on a hot path has an index.
- Lists are paginated with `take` + `cursor`. Default `PAGE_SIZE`, max
  `PAGE_SIZE_MAX`. The event log uses `EVENTS_PAGE_SIZE` and
  `EVENTS_PAGE_SIZE_MAX` instead.
- A write that touches more than one row is one transaction.
- `jsonb` is for payloads and replayed results. Never query inside a `jsonb`
  column for game logic.

## 6. Local setup

In Docker Compose, the API connects to `altycoon-db:5432` and the data is kept
in the named `altycoon_stack_pgdata` volume. For host development, the current
workspace uses the local Windows service on `127.0.0.1:5432`; details are in
`agent.md` §4.1. These are separate databases.

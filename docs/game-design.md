# AlTycoon game design

This is the implemented MVP. The NestJS backend owns every rule and every number.
The admin dashboard calls backend services directly. The Discord bot is a
separate app (`apps/discord-bot`) and calls the backend over HTTP. Neither
computes an outcome or writes game data directly.

## 1. Player account

- One global account per Discord user, keyed by `discordId`. It is the same
  account on every Discord server.
- Starting values: money `$100`, level `1`, XP `0`, `Wooden Pickaxe` equipped.
- The starting money is written as a `REGISTRATION` transaction and counted in
  `totalMoneyEarned`.
- A restricted (`bannedAt` set) player is refused by every bot player route
  (profile, mine, manufacture, inventory, sell, shop, equipment) with
  `ACCOUNT_BANNED`.
- Players are created by `/start` in Discord. The dashboard is administrative
  only and does not create players.

## 2. Mines and mining

Mining happens in a **mine**. A mine has a name, depth, cooldown, XP per roll
and a list of ore deposits. The game currently seeds one mine, `starter_mine`
(Starter Mine, depth 1). The schema, service and admin API already support
more mines. The full future plan is in `docs/mining-system.md`.

Mining has a per-mine cooldown (default 30 seconds). Each `/mine` operation
makes `MINING_ROLLS` (10) weighted rolls on the active deposits of the mine
that are active items whose `obtainedFrom` includes `MINING`. Each deposit has:

- `weight`: its chance to be chosen on a roll.
- `hardness`: the minimum pickaxe power that can break it.
- `yieldMin` / `yieldMax`: units from one successful swing.

The equipped pickaxe gives the tool power (`miningMultiplier`; `1.0` with no
pickaxe). If the power is below the ore hardness, the swing fails and breaks
nothing; the count is returned as `failedSwings`. A successful swing adds a
whole number between `yieldMin` and `yieldMax` of the ore to inventory. Item
category does not limit which system can include an item. An item can belong
to both mining and exploration.

The operation awards `mine.xpPerRoll × 10` XP (default `10 × 10 = 100`), adds 1
to `totalMined` (one successful `/mine` command), adds the total yield to
`totalItemsCollected`, and records one `MiningOperation` per mined item with the
`mineId`. Each successful action also creates one durable activity log entry
with its timestamp, item quantities and XP. If no active weighted deposit
exists, the action is refused with `ACTION_NOT_ALLOWED`. A mine with only ore
that is too hard for the tool gives 0 items, no `MiningOperation` row, and
still uses the cooldown and gives XP.

| Item ID | Name | Rarity | Default weight | Hardness | Yield | Sell price |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `stone` | Stone | Common | 35 | 1.0 | 1-2 | $2 |
| `coal` | Coal | Common | 25 | 1.0 | 1-2 | $5 |
| `copper_ore` | Copper Ore | Uncommon | 15 | 1.0 | 1 | $12 |
| `iron_ore` | Iron Ore | Uncommon | 10 | 1.2 | 1 | $25 |
| `cobalt_ore` | Cobalt Ore | Rare | 5 | 1.5 | 1 | $50 |
| `gold_ore` | Gold Ore | Rare | 7 | 2.0 | 1 | $80 |
| `diamond` | Diamond | Very rare | 3 | 3.0 | 1 | $300 |

Mines and deposits are stored in the `mine` and `mine_deposit` tables and are
editable in the admin panel. The Mining page edits the default mine: cooldown,
XP per roll, weights or the full deposit list (weight, hardness, yield). Admins
can add any item from the Items catalog with a positive weight. On the Items
page, the `Obtained from` MINING checkbox adds or removes a deposit on the
default mine (default weight 10, hardness 1.0, yield 1). Saving deposits keeps
`Item.obtainedFrom` in sync. Inactive items are skipped. The legacy
`mining_weights` key in `game_config` is not read by the runtime; the
migration seeds the first mine from it.

### Atomic pickup

The pickup is atomic: player row lock, cooldown check, capacity check,
inventory write, XP/level write, stats and mining logs commit together.

### Cooldown

The cooldown row is per `(playerId, MINING)`. While it is active the backend
answers `COOLDOWN_ACTIVE` with the remaining seconds. A failed mine (for example
a full inventory) rolls back the whole transaction, including the cooldown.

### Exploration

`/explore` searches for items whose `obtainedFrom` includes `EXPLORATION`, in
its independently configured item list. It is not mining: the pickaxe multiplier does not
apply. Exploration has a cooldown of `EXPLORATION_COOLDOWN_S` (default 60
seconds) on the per-player `EXPLORATION` cooldown row.

Each exploration makes `EXPLORATION_ROLLS` (10) weighted rolls on the active
exploration items. Each roll picks one item by weight and adds 1 unit. The
results are grouped by item, so one action can find several items. The weights
are stored in `game_config` under
`exploration_weights` and fall back to `DEFAULT_EXPLORATION_WEIGHTS` only before
an admin has saved an exploration list. Admins can include any catalog item or
remove it by setting its weight to 0. The mining and exploration lists are
independent.

| Item ID | Name | Rarity | Default weight | Sell price |
| --- | --- | --- | ---: | ---: |
| `stone` | Stone | Common | 20 | $2 |
| `scrap_metal` | Scrap Metal | Common | 50 | $8 |
| `shattered_glass` | Shattered Glass | Common | 30 | $4 |
| `broken_bulb` | Broken Bulb | Common | 20 | $3 |

Stone is the one default item that belongs to both systems. Gold Ore and the
other mining resources belong only to mining. Scrap items belong only to
exploration.

The exploration gives `EXPLORATION_XP × EXPLORATION_ROLLS` (100) XP, adds the total yield to
`totalItemsCollected`, and does not change `totalMined`. The operation is
atomic: player row lock, banned check, cooldown check, inventory write,
XP/level write and stats commit together. A failed exploration (for example a
full inventory) rolls back the whole transaction, including the cooldown. A
banned player is refused with `ACCOUNT_BANNED`. If no active exploration item
has a positive weight, the action is refused with `ACTION_NOT_ALLOWED`.

Scrap items are normal inventory items. They can be sold with `/sell` like any
other item. Recycling is a planned later use and is not implemented.

## 3. Manufacturing

Manufacturing turns an ore into pure metal after a processing time. Recipes are
stored as a list in `game_config` under `manufacturing_config` and editable in
the admin panel. Each recipe has an `id` (used in Discord), an input item and
quantity, an output item and quantity, a time per batch, a byproduct item,
chance and quantity per batch, and an `isActive` flag. Default recipes:

| Recipe id | Input | Output | Time per batch | Byproduct | Chance |
| --- | --- | --- | ---: | --- | ---: |
| `pure_iron` | 1x Iron Ore (`iron_ore`) | 1x Iron Bar (`iron_bar`) | 60 s | 1x `coal` | 25% |
| `pure_copper` | 1x Copper Ore (`copper_ore`) | 1x Copper Bar (`copper_bar`) | 90 s | 1x `coal` | 20% |
| `pure_gold` | 1x Gold Ore (`gold_ore`) | 1x Gold Bar (`gold_bar`) | 120 s | 1x `coal` | 10% |

Rules:

- A player has at most one manufacturing job at a time.
- The job quantity is the number of batches (default `1`, range `1` to `1000`).
  Total input is `inputQuantity × quantity`. Total output is `outputQuantity ×
  quantity`. Total time is `durationSeconds × quantity`.
- Starting a job locks the player row and removes the total input from
  inventory in the same transaction. The job stores a copy of the chosen recipe,
  the batch count, `startedAt` and `readyAt = startedAt + total time seconds`.
- An unknown or disabled recipe id is refused with `NOT_FOUND`. While a job
  exists, a new start is refused with `ACTION_NOT_ALLOWED`.
- A job cannot be collected before `readyAt`. Collecting early is refused with
  `ACTION_NOT_ALLOWED` and the remaining seconds.
- Collecting a ready job adds the total output in one transaction. Then the
  backend rolls once per batch: for each batch, if `roll × 100 <
  byproductChancePercent`, that batch adds `byproductQuantity` of the byproduct
  item. Chance `0` never gives a byproduct. An inactive or missing byproduct
  item gives no byproduct.
- Collecting checks inventory capacity and stack limits. If an item does not
  fit, the transaction rolls back and the job stays for a later collect.
- A banned player cannot start or collect a job.
- The job row is deleted after a successful collect.

In Discord, `/manufacture recipe:<id> quantity:<n>` (and `!manufacture <id>
[quantity]`, for example `!manufacture pure_iron 5`) checks the player state:

- No job and no recipe given: show the list of active recipes.
- No job and a recipe given: start that recipe for the given number of batches.
- Job ready: collect the output and roll the byproducts.
- Job still running: show the remaining time until collection.

Recipe autocomplete lists active recipes. The bot formats the result. The API
decides every reward and chance.

## 4. Inventory

- Items are stackable resources with a per-item `maxStack` (default 9999).
- Total inventory capacity is configurable (default 100 total units).
- Players can use `/upgrade` or `!upgrade` to buy up to three personal capacity upgrades. Each upgrade's money and item costs are removed atomically and the added capacity applies to mining, exploration, manufacturing and inventory grants.
- Default upgrades: +50 slots for $500 and 25 Scrap Metal; +50 for $1,500 and 25 Iron Ore; +100 for $5,000 and 20 Copper Bars. Players can view their current capacity with `/inventory` or `!inventory`.
- Grants above capacity or above the stack limit answer `INVENTORY_FULL`.
- Removing more than owned answers `INSUFFICIENT_ITEMS`.
- Empty stacks are deleted.

## 5. Leveling

Required XP for the next level is `xpPerLevelBase × currentLevel`
(default base 100: 100 XP at level 1, 200 XP at level 2, and so on).
One mining operation has 10 rolls and gives `10 × xpPerRoll` XP (default 100 from
`xpPerRoll = 10`).
Overflow XP carries into the next level and a single action can cross several
levels.

## 6. Equipment and shop

The pickaxe `miningMultiplier` is the **mining power** of the tool. It is not
a yield multiplier: a swing breaks an ore only when the power is at least the
ore hardness (see §2). A missing pickaxe gives power 1.0.

| Equipment ID | Name | Price | Power | Required level |
| --- | --- | ---: | ---: | ---: |
| `wooden_pickaxe` | Wooden Pickaxe | Free | 1.0x | 1 |
| `stone_pickaxe` | Stone Pickaxe | $250 | 1.2x | 1 |
| `iron_pickaxe` | Iron Pickaxe | $1,000 | 1.5x | 1 |
| `gold_pickaxe` | Gold Pickaxe | $5,000 | 2.0x | 1 |
| `diamond_pickaxe` | Diamond Pickaxe | $20,000 | 3.0x | 1 |

Buying deducts money atomically, records a `PURCHASE` transaction, adds the
equipment and equips it. Buying owned equipment answers `ALREADY_OWNED`; the
Discord shop then equips that item. The shop can be disabled in settings.
Equipment metadata, prices, multipliers, unlock levels and availability are
editable through admin endpoints.

## 7. Selling

- `/sell item:<id> amount:<n>` sells that many of one item.
- `/sell item:<id>` sells all of that item.
- `/sell` sells every inventory item with a sell price above zero.
- Sale money is `floor(sellPrice × sellMultiplier × quantity)`.
- Sales create one `SELL` transaction per sale action and credit money in the
  same transaction as the inventory removal.

## 8. Discord commands

| Command | Purpose |
| --- | --- |
| `/start` | Create the global account, or show a welcome back message |
| `/profile` | Money, level, XP, pickaxe and basic statistics |
| `/mine` | Mine one resource with cooldown and equipment multiplier |
| `/explore` | Search for one random scrap item with cooldown |
| `/manufacture [recipe] [quantity]` | List recipes, start a recipe job, or collect a ready job |
| `/inventory` | Inventory list and capacity |
| `/upgrade` | Buy the next inventory capacity upgrade with money and materials |
| `/sell [item] [amount]` | Sell one item, one stack or everything eligible |
| `/shop` | Show pickaxes and open a select menu to buy or equip |
| `/leaderboard [sort]` | Top players by money, XP or level |
| `/status` | Check the API, database and bot. Uses `GET /health` and bot uptime and gateway ping. The reply is ephemeral |

Item autocomplete uses the player's inventory. The bot runs in its own process
and calls `/api/v1/bot/*` with `BOT_API_SECRET`. Command errors are ephemeral
and give short player messages; internal exceptions and database details never
reach Discord.

## 9. Application emojis

- Items store `emojiName`, not a Discord emoji ID.
- The bot fetches application-owned emojis from Discord REST, caches them
  for 5 minutes and formats `<:name:id>` or `<a:name:id>`.
- If an emoji is missing, a plain Unicode fallback is used.
- The bot sends its emoji list and status to the API on startup and every 30
  seconds. The admin Discord screen lists name, ID, animated flag, availability
  and the mapped game item, and can request a refresh on the next heartbeat.

## 10. Settings

Editable in the admin panel, persisted in `game_config`, audited on every
change: `startingMoney`, `miningCooldownSeconds`, `miningXp`, `xpPerLevelBase`,
`inventoryCapacity`, `sellMultiplier`, `shopEnabled`, `exploration_weights`
(scrap item weights) and `manufacturing_config` (the recipe list: `id`,
`inputItemId`, `outputItemId`, `inputQuantity`, `outputQuantity`,
`durationSeconds`, `byproductItemId`, `byproductChancePercent`,
`byproductQuantity`, `isActive`).

A mine owns its `cooldownSeconds` and `xpPerRoll`. The settings view and the
settings update for `miningCooldownSeconds` and `miningXp` are mapped to the
default mine, so both admin pages stay in sync. `mining_weights` is a legacy
key that the runtime no longer reads.

## 11. Rejected cases and error codes

| Case | Code |
| --- | --- |
| Unknown player | `NOT_FOUND` |
| Restricted player | `ACCOUNT_BANNED` |
| Cooldown still running | `COOLDOWN_ACTIVE` (429, with `Retry-After`) |
| Not enough money | `INSUFFICIENT_FUNDS` |
| Not enough items | `INSUFFICIENT_ITEMS` |
| Inventory or stack full | `INVENTORY_FULL` |
| Equipment already owned | `ALREADY_OWNED` |
| Unknown or disabled recipe | `NOT_FOUND` |
| Disabled/unsupported action, active job, job not ready, no active mineable or exploration item, disabling the last active mine, or item with sell price 0 | `ACTION_NOT_ALLOWED` |
| Unknown or inactive mine | `NOT_FOUND` |
| Duplicate item/equipment/mine id | `ITEM_EXISTS` |

## 12. Not in the MVP

Player-to-player marketplace listings, item crafting, scrap recycling, energy
timers, server-specific Discord configuration and guild-level leaderboards are
not implemented. Multiple active mines and the mine management screen are
planned; see `docs/mining-system.md`. The Marketplace dashboard page is an
explicit empty state, not mock data.

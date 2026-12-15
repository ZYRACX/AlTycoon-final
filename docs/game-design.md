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
- A restricted (`bannedAt` set) player cannot mine, sell or use the shop.
- Players are created by `/start` in Discord. The dashboard is administrative
  only and does not create players.

## 2. Resources and mining

Mining has a configurable cooldown (default 30 seconds). Each `/mine` operation
picks one active resource by weight, adds it to inventory, awards XP and records
one `MiningOperation`.

| Item ID | Name | Rarity | Default weight | Sell price |
| --- | --- | --- | ---: | ---: |
| `stone` | Stone | Common | 40 | $2 |
| `coal` | Coal | Common | 25 | $5 |
| `copper_ore` | Copper Ore | Uncommon | 15 | $12 |
| `iron_ore` | Iron Ore | Uncommon | 10 | $25 |
| `gold_ore` | Gold Ore | Rare | 7 | $80 |
| `diamond` | Diamond | Very rare | 3 | $300 |

Weights, cooldown and mining XP are stored in `game_config` and editable in the
dashboard. Inactive resources are skipped. If no active weighted resource exists,
the action is refused with `ACTION_NOT_ALLOWED`.

### Yield and equipment multiplier

- `1.0x` gives 1 item.
- Whole multipliers give that many items (`2.0x` = 2, `3.0x` = 3).
- A fractional multiplier gives the whole part plus a chance of one extra item
  equal to the fraction (`1.2x` = 1 with a 20% chance of 2).
- The pickup is atomic: player row lock, cooldown check, capacity check,
  inventory write, XP/level write, stats and mining log commit together.

### Cooldown

The cooldown row is per `(playerId, MINING)`. While it is active the backend
answers `COOLDOWN_ACTIVE` with the remaining seconds. A failed mine (for example
a full inventory) rolls back the whole transaction, including the cooldown.

## 3. Inventory

- Items are stackable resources with a per-item `maxStack` (default 9999).
- Total inventory capacity is configurable (default 100 total units).
- Grants above capacity or above the stack limit answer `INVENTORY_FULL`.
- Removing more than owned answers `INSUFFICIENT_ITEMS`.
- Empty stacks are deleted.

## 4. Leveling

Required XP for the next level is `xpPerLevelBase × currentLevel`
(default base 100: 100 XP at level 1, 200 XP at level 2, and so on).
One mining operation gives `miningXp` XP (default 10). Overflow XP carries into
the next level and a single action can cross several levels.

## 5. Equipment and shop

| Equipment ID | Name | Price | Multiplier | Required level |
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

## 6. Selling

- `/sell item:<id> amount:<n>` sells that many of one item.
- `/sell item:<id>` sells all of that item.
- `/sell` sells every inventory item with a sell price above zero.
- Sale money is `floor(sellPrice × sellMultiplier × quantity)`.
- Sales create one `SELL` transaction per sale action and credit money in the
  same transaction as the inventory removal.

## 7. Discord commands

| Command | Purpose |
| --- | --- |
| `/start` | Create the global account, or show a welcome back message |
| `/profile` | Money, level, XP, pickaxe and basic statistics |
| `/mine` | Mine one resource with cooldown and equipment multiplier |
| `/inventory` | Inventory list and capacity |
| `/sell [item] [amount]` | Sell one item, one stack or everything eligible |
| `/shop` | Show pickaxes and open a select menu to buy or equip |
| `/leaderboard [sort]` | Top players by money, XP or level |

Item autocomplete uses the player's inventory. The bot runs in its own process
and calls `/api/v1/bot/*` with `BOT_API_SECRET`. Command errors are ephemeral
and give short player messages; internal exceptions and database details never
reach Discord.

## 8. Application emojis

- Items store `emojiName`, not a Discord emoji ID.
- The bot fetches application-owned emojis from Discord REST, caches them
  for 5 minutes and formats `<:name:id>` or `<a:name:id>`.
- If an emoji is missing, a plain Unicode fallback is used.
- The bot sends its emoji list and status to the API on startup and every 30
  seconds. The admin Discord screen lists name, ID, animated flag, availability
  and the mapped game item, and can request a refresh on the next heartbeat.

## 9. Settings

Editable in the admin panel, persisted in `game_config`, audited on every
change: `startingMoney`, `miningCooldownSeconds`, `miningXp`, `xpPerLevelBase`,
`inventoryCapacity`, `sellMultiplier`, `shopEnabled`, and `mining_weights`.

## 10. Rejected cases and error codes

| Case | Code |
| --- | --- |
| Unknown player | `NOT_FOUND` |
| Restricted player | `ACCOUNT_BANNED` |
| Cooldown still running | `COOLDOWN_ACTIVE` (429, with `Retry-After`) |
| Not enough money | `INSUFFICIENT_FUNDS` |
| Not enough items | `INSUFFICIENT_ITEMS` |
| Inventory or stack full | `INVENTORY_FULL` |
| Equipment already owned | `ALREADY_OWNED` |
| Disabled/unsupported action | `ACTION_NOT_ALLOWED` |
| Duplicate item/equipment id | `ITEM_EXISTS` |

## 11. Not in the MVP

Player-to-player marketplace listings, crafting, energy timers, server-specific
Discord configuration and guild-level leaderboards are not implemented. The
Marketplace dashboard page is an explicit empty state, not mock data.


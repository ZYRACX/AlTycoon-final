# Roadmap

This roadmap reflects the implemented AlTycoon MVP: players use the Discord
bot, the React app is an admin panel, and the NestJS API is the source of truth.

## Implemented

| Area | State |
|---|---|
| Username/password authentication, rotating sessions, ban checks, cleanup and rate limiting | Implemented |
| Admin roles, player management, audit, item/inventory/economy/mining/equipment/settings screens | Implemented |
| PostgreSQL persistence and Prisma migrations for accounts and game systems | Implemented |
| Game services for player accounts, mining, manufacturing, cooldowns, inventory, selling, leveling and equipment | Implemented |
| Mining rework: one first-class mine (`starter_mine`) with ore deposits, hardness, yield ranges, pickaxe power and admin `/admin/mines` API | Implemented; multi-mine plan in `docs/mining-system.md` |
| Exploration system: `/explore` makes 10 random scrap rolls (scrap metal, shattered glass, broken bulb) with a cooldown; scrap can be sold | Implemented |
| Manufacturing system: recipe list (pure iron, pure copper, pure gold and more) with admin-set input, output, time, byproduct chance, batch quantity and admin panel section | Implemented |
| Discord bot with `/start`, `/profile`, `/mine`, `/manufacture`, `/inventory`, `/sell`, `/shop`, `/leaderboard`, `/status` | Implemented; requires Discord credentials and matching `BOT_API_SECRET` |
| Shop select menu and inventory based item autocomplete | Implemented |
| Bot status/emoji heartbeat, admin status view, Unicode emoji fallbacks | Implemented |
| Docker Compose for PostgreSQL, migration runner, API and Nginx web panel | Implemented; stack started and health checks pass (`/api/v1/health` returns `db: up`) |
| pgAdmin Compose service | Implemented on loopback with a persistent settings volume; GUI started |
| Discord bot in Compose profile `discord` | Implemented; started and connected when bot credentials are set |
| Player-to-player marketplace | Not implemented; dashboard shows an explicit empty state |

## Known follow-ups

- Defer Discord interactions before API calls and edit the reply after the API
  response. Discord interactions can expire while a slow request is pending.
- Remove the inaccurate “full energy bar” claim from the `/start` welcome text;
  energy is not part of the current game design.
- Add a documented database backup and restore procedure before any deployment
  that contains data worth preserving.
- Add game state synchronization only if the product needs it. `/state`,
  `/actions`, `/events` and socket state sync are reserved contracts, not
  implemented features.

## Mining system: future plan

The mining rework starts with one mine (`starter_mine`). The schema (`mine`,
`mine_deposit`), the mining service (`mineId` parameter on
`MiningService.mine`), the history column (`mining_operation.mine_id`) and the
admin API (`/admin/mines`) already support multiple mines. The planned steps
are in `docs/mining-system.md`: player mine choice and `/mines`, per-mine
cooldown and unlock rules, the admin mine management screen with per-mine
statistics, and later tycoon mechanics such as upkeep, workers or depletion.

## Product limits

The MVP does not include player trading, crafting, energy, guild-specific
settings, guild leaderboards, or browser-based player gameplay. Do not add game
rules or content outside `docs/game-design.md` without updating that design.


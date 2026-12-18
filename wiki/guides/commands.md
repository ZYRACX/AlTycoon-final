# Commands

You can play AlTycoon with slash commands in Discord. You can also use message
commands with the `!` prefix.

## Slash commands

| Command | What it does | Example |
| --- | --- | --- |
| `/start` | Create your account, or show a welcome back message | `/start` |
| `/profile` | Show your money, level, XP, pickaxe, and stats | `/profile` |
| `/mine` | Mine for resources | `/mine` |
| `/manufacture` | List recipes, start a job, or collect a ready job | `/manufacture recipe:pure_iron quantity:5` |
| `/inventory` | Show your items and inventory space | `/inventory` |
| `/sell` | Sell one item, an amount, or everything you can sell | `/sell item:stone amount:10` |
| `/shop` | Show pickaxes and open the buy or equip menu | `/shop` |
| `/leaderboard` | Show the top players by money, XP, or level | `/leaderboard sort:money` |
| `/status` | Check that the bot is online | `/status` |

## Message commands

Put `!` before the command name. Message commands use the same names as slash
commands.

| Command | Example |
| --- | --- |
| `!start` | `!start` |
| `!profile` | `!profile` |
| `!mine` | `!mine` |
| `!manufacture` | `!manufacture pure_iron 5` |
| `!inventory` | `!inventory` |
| `!sell` | `!sell stone 10` |
| `!shop` | `!shop` |
| `!leaderboard` | `!leaderboard xp` |
| `!status` | `!status` |

Use `/shop` to open the pickaxe menu and buy or equip a pickaxe. The message
command `!shop` only shows the pickaxe list.

## Autocomplete

- `/sell` suggests items from your inventory.
- `/manufacture` suggests the recipe names.
- `/manufacture` with no recipe lists all recipes when you have no job, or
  collects your ready job.

# Client and backend communication

AlTycoon has two client interfaces with different jobs: the React admin
 dashboard and the player facing Discord bot. Both call the NestJS API, which
owns game rules and persistent data. See `api.md` for paths and payloads.

## 1. Web admin traffic

In host development, Vite runs at `http://127.0.0.1:5173` and proxies `/api/`
to the API at `127.0.0.1:3000`. In Docker, Nginx serves the built web app and
proxies `/api/` and `/socket.io` to the API over the Compose network. The API
binds to `127.0.0.1` for host development and `0.0.0.0` inside its private
container network; Compose does not publish the API port by default.

When `VITE_API_URL` is unset, the browser uses `window.location.origin`, making
the web and API same-origin from the browser's perspective. An explicitly set
`VITE_API_URL` can point to a separately hosted API and is public configuration,
never a place for a secret.

## 2. Admin account authentication

The browser stores the short lived access token in memory and sends it as a
Bearer token. The refresh token is an `httpOnly`, `SameSite=Lax` cookie. The
API validates every request, checks current ban status, and checks admin role
for admin routes. The web app does not read the cookie, connect to PostgreSQL,
or calculate game outcomes.

The API applies CORS for the configured web origin, security headers and
`Cache-Control: no-store` for auth/admin responses. Writes from another Origin
are refused. Local Compose uses plain HTTP on loopback with `NODE_ENV=development`
so the refresh cookie works without TLS. This Compose setup is for local use;
public hosting needs HTTPS and production cookie settings.

## 3. Discord player request flow

```text
Discord player
  → Discord interaction
  → discord-bot command handler
  → HTTP request to /api/v1/bot/* with BOT_API_SECRET
  → validated NestJS controller
  → game service + PostgreSQL transaction
  → typed response
  → bot formats an ephemeral or public Discord reply
```

The Discord bot uses the Discord user ID as the global player account key. It
sends the Discord ID, username and display name to `/bot/players/start`; later
commands use the same ID. Bot requests are authenticated separately from web
users with `Authorization: Bearer <BOT_API_SECRET>`. The bot cannot access the
database and does not choose resource drops, prices, XP or balances.

Bot status and emoji inventory are reported to `/bot/status` on startup and
about every 30 seconds. The API keeps the latest report in memory for the admin
Discord screen. The screen can request an emoji refresh, which the bot reads on
a later heartbeat.

### Discord command mapping

| Discord command | API behavior |
|---|---|
| `/start` | Find or create the player account. |
| `/profile` | Read profile, equipment, XP and player stats. |
| `/mine` | Run one atomic mining operation. |
| `/manufacture [recipe] [quantity]` | Read the job state. With no job: list recipes when no recipe is given, or start the chosen recipe for `quantity` batches (default 1). With a job: collect it when ready, or show remaining time. Recipe autocomplete lists active recipes. |
| `/inventory` | Read inventory and capacity. |
| `/sell` | Sell a selected item/quantity or all saleable inventory. Item choices use inventory autocomplete. |
| `/shop` | Read active equipment; a select menu buys an item or equips an already owned one. |
| `/leaderboard` | Read top players sorted by money, XP or level. |
| `/status` | Call `GET /health` (checks the API and the database) and report bot uptime and gateway ping. |

Message commands use the same names with the `!` prefix: `!start`, `!profile`,
`!mine`, `!manufacture`, `!inventory`, `!sell`, `!shop`, `!leaderboard` and
`!status`. `!manufacture <recipe> [quantity]` starts a recipe job, for example
`!manufacture pure_iron 5`; it also accepts the output item id such as
`iron_bar`. With no job and no recipe it lists recipes. `!sell [item] [amount]`
accepts an item name or ID and an optional positive quantity; omitting the item
sells all saleable inventory. `!leaderboard [money|xp|level]` selects the sort.
Aliases can be added per command in `MESSAGE_COMMANDS` in the bot's
`src/commands.ts`. The Discord application must have the Message Content intent
enabled for the bot to receive message command text.

The bot must acknowledge Discord interactions promptly before waiting on API
requests, then edit/follow up with the result. Discord expires unacknowledged
interactions quickly; this response timing is a known implementation follow-up.

## 4. Game API and sockets

Current game actions are dedicated REST endpoints under `/api/v1/bot/*` for
the bot adapter and `/api/v1/admin/*` for management. `/state`, `/actions` and
`/events` are reserved contracts, not implemented runtime endpoints. Do not
build a client against them yet.

The Socket.IO namespace `/game` currently verifies an access token at the
handshake and places the socket in its own user room. State sync events are not
implemented. The admin dashboard uses REST refetching and does not depend on
socket pushes. The Discord bot uses the Discord Gateway, not the game socket.

## 5. Failures and retries

The API returns `{ code, message, details? }`. The web client can refresh once
on `401` using its refresh cookie. Game errors such as `COOLDOWN_ACTIVE`,
`INSUFFICIENT_FUNDS`, `INSUFFICIENT_ITEMS` and `INVENTORY_FULL` are mapped by
the bot to short player-facing messages. Unexpected errors are logged by the
bot and receive a generic reply; database details are not included in Discord
messages.

The bot API client has a 10-second request timeout. Because Discord needs an
acknowledgement before its interaction deadline, command handlers should defer
before an API call and edit the deferred reply after receiving the result. A
network timeout or API error should leave game writes atomic at the server.

## 6. Docker networking

The web container is the only published service and binds to host loopback by
default (`127.0.0.1:8080`). Nginx reaches `api:3000`; the API reaches
`altycoon-db:5432`; the bot reaches `api:3000`. These service names work only on
the Compose network. The API and database have no host port mapping unless the
operator deliberately adds one.



# agent.md

Guide for AI agents and humans who work on **AlTycoon**, a multiplayer tycoon
game. Read this file first. Read `docs/` and `skills/` before you write code.

> Status: AlTycoon MVP game systems are implemented. Auth, admin dashboard,
> PostgreSQL game tables and the separate `apps/discord-bot` app exist. The
> game content is defined in `docs/game-design.md` (resources, mining,
> manufacturing, inventory, selling, pickaxes, leveling, shop, admin settings).

---

## 1. What the app is

A full-stack multiplayer tycoon game. The NestJS backend is the single source
of truth. The React app is the administrative dashboard. The Discord bot is a
separate app (`apps/discord-bot`) and the player-facing interface. It calls the
API over HTTP; both interfaces use the same backend game services.

Game content (items, costs, timers, progression, rules) is defined in
`docs/game-design.md` and editable through the admin panel where specified. Do
not invent an item, a price, a building, or a rule outside that design.

The three communication contracts are complete:

- client ↔ backend: `docs/api.md` and `docs/client-server.md`
- backend ↔ database: `docs/backend-database.md` and `docs/database.md`

## 2. Stack (fixed)

| Layer     | Choice                                              | Version |
| --------- | --------------------------------------------------- | ------- |
| Frontend  | React + TypeScript + Vite                           | React 19 |
| UI        | Tailwind CSS + shadcn/ui                            | Tailwind 4 |
| Backend   | NestJS (REST + Socket.IO gateway)                  | Nest 11 |
| Bot       | Separate discord.js app (`apps/discord-bot`), calls API over HTTP | discord.js 14 |
| Database  | PostgreSQL                                          | 18 |
| ORM       | Prisma (schema first, typed client)                 | 6 |
| Realtime  | Socket.IO (`@nestjs/websockets`, `@nestjs/platform-socket.io`) | 4 |
| Validation| zod (shared schema package, one schema for web + api) | 3 |
| Tests     | Vitest (web, shared), Jest + Supertest (api)        | - |
| Package manager | pnpm workspaces                              | 12 |

Rules:
- Do not add a new library if the stack above or the repo already has it.
- Do not add a second state library. Use TanStack Query for server state and
  React state (or `useReducer`) for local state.
- Do not replace Prisma with TypeORM. Raw SQL is allowed only where
  `docs/backend-database.md` §1 allows it.

## 3. Repo layout (target)

```
.
├── agent.md
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── client-server.md
│   ├── backend-database.md
│   ├── database.md
│   ├── game-design.md
│   └── constants.md
├── skills/
│   ├── web-ui/SKILL.md
│   ├── api-module/SKILL.md
│   ├── db-schema/SKILL.md
│   └── game-engine/SKILL.md
├── apps/
│   ├── web/          # React admin dashboard
│   ├── api/          # NestJS app (single source of truth)
│   └── discord-bot/  # Separate Discord bot app (calls the API)
├── packages/
│   └── shared/       # zod schemas, types, constants, error codes
└── pnpm-workspace.yaml
```

The shared package is the only import path between web and api. Web must never
import from `apps/api`. Api must never import from `apps/web`.

## 4. Commands (target)

```
pnpm install                        # install all workspaces
pnpm --filter @tycoon/api prisma migrate dev  # create and apply a migration
# Database 'tycoon' and its user are made once by hand. See §4.1.
pnpm dev                            # web on 127.0.0.1:5173, api on 127.0.0.1:3000
pnpm bot                            # build and start apps/discord-bot
pnpm typecheck                      # tsc --noEmit in every workspace
pnpm test                           # unit tests
pnpm verify                         # shared build, Prisma validate, typecheck, tests
pnpm hooks:install                  # run pnpm verify on every git push
pnpm lint
pnpm build
```

Always bind dev servers to `127.0.0.1`. Never `0.0.0.0`.

## 4.1 Database: local service or Docker

The workspace database currently uses a local PostgreSQL 18 install. A
PostgreSQL 18 Docker service (`altycoon-db`) is configured in
`docker-compose.yml` for Docker-based setups; setup steps for both are in
`docs/README.md`.

The Windows service is `postgresql-x64-18`. The server settings (`postgresql.conf`,
`pg_hba.conf`) and the `data` folder are in
`C:/Program Files/PostgreSQL/18/data`. The client programs (`psql`,
`createdb`) are in `C:/Program Files/PostgreSQL/18/bin`.

One-time setup on the machine:

1. Install PostgreSQL 18 for Windows. This machine has 18.7 at that path.
2. Make sure the service runs on `127.0.0.1:5432`.
3. Create the user and the database. `psql` must be on `PATH` already. If it is
   not, call it from `C:/Program Files/PostgreSQL/18/bin`.

   ```
   psql -h 127.0.0.1 -U postgres -c "CREATE USER tycoon WITH PASSWORD '<pick-one>' CREATEDB;"
   psql -h 127.0.0.1 -U postgres -c "CREATE DATABASE tycoon OWNER tycoon;"
   ```

   `CREATEDB` is needed because `prisma migrate dev` makes a temporary shadow
   database. Without this right, the migration stops with error `P3014`
   ("permission denied to create database").

4. Put the connection string in `apps/api/.env`:

   ```
   DATABASE_URL="postgresql://tycoon:<password>@127.0.0.1:5432/tycoon"
   ```

5. Apply the migration and generate the client:

   ```
   pnpm --filter @tycoon/api prisma migrate dev --name init
   ```

Start and stop the database with the Windows service commands:

```
powershell.exe -NoProfile -Command 'Get-Service *postgres*'
powershell.exe -NoProfile -Command 'Start-Service postgresql-x64-18'
powershell.exe -NoProfile -Command 'Stop-Service postgresql-x64-18'
```

Do not add Docker later unless the user asks for it.

## 5. Work rules for an agent

1. Small change, small diff. Fix the cause, not the symptom.
2. Read `docs/constants.md` before you write a number in code. If the number is
   missing, add it there and in `packages/shared/src/constants.ts`.
3. Pick a skill from `skills/` before you start a task:
   - new screen or component → `skills/web-ui`
   - new endpoint or gateway event → `skills/api-module`
   - new table or column → `skills/db-schema`
   - new command or rule in the engine → `skills/game-engine`
4. Every API input is parsed by a zod schema from `packages/shared`. No manual
   `req.body` field checks.
5. The server is the source of truth for state. The client never decides that an
   action is valid or that a number changed.
6. One write path: a command goes over `POST /actions`, never over the socket.
   The socket only pushes state.
7. Secrets stay in `.env`. Never commit or print `.env` values. Never put a
   secret in a `VITE_` variable; Vite inlines those into the browser bundle.
8. Follow `docs/game-design.md` for game content. Add new items or rules there
   first, then in shared schemas/constants and the backend services. Never put
   a reward calculation in a Discord handler or a React component.
9. Do not run `git push`, deploy, or touch production data unless the user asks.
10. Write a test for every feature you add, in the same change. Api code uses
    Jest (`*.spec.ts` next to the file). Web code uses Vitest. The test names
    the behavior in `docs/`, and it must fail before the feature and pass after.
11. When you finish, report what you checked. A build is not a test of the game.

## 6. Definition of done for a change

- `pnpm typecheck` passes.
- The focused test for the changed logic passes.
- The new behavior matches the exact path, name, event, or field in `docs/`.
- If a document is now wrong, update the document in the same change.

## 7. Glossary

- **State**: the current game data of one player. One row in the database. Has a
  `revision` number.
- **Action**: one command from the client, `POST /actions`. Has an `actionId`
  for idempotency.
- **Event**: one row in the append-only log with a `seq` number. Used to sync.
- **Revision**: the version of the state. Increases by 1 on each applied action.
  One action can write more than one event, so revision and `seq` differ.
- **Sequence** (`seq`): the position of an event in the log. The newest one is
  `latestSeq`.
- **Guest**: a user with no email.

## 8. Files to keep in sync

| If you change         | Also update                                          |
| --------------------- | ---------------------------------------------------- |
| a table or column     | `docs/database.md`, `docs/backend-database.md`        |
| an endpoint or event  | `docs/api.md`, `docs/client-server.md`, shared schemas |
| a query or transaction| `docs/backend-database.md`                            |
| an action type        | `docs/game-design.md`, `docs/api.md`, `skills/game-engine`, shared schemas |
| a socket push          | `docs/api.md` §7, `docs/client-server.md` §7, shared event types |
| a limit or timeout    | `docs/constants.md`, shared consts                    |

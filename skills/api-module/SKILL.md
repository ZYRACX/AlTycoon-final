---
name: api-module
description: Add or change a REST endpoint, a service, or a Socket.IO push in the NestJS app (apps/api). Use for controllers, services, guards, validation, and error handling.
---

# Skill: api-module

Applies to `apps/api`. Read `agent.md` and `docs/api.md` first.

## Shape of a module

```
modules/<name>/
├── <name>.module.ts
├── <name>.controller.ts   # REST only
├── <name>.service.ts      # logic, no HTTP, no socket
├── <name>.gateway.ts      # only when it owns socket events
└── <name>.service.spec.ts
```

Register the module in `app.module.ts`. Nothing else imports its service
directly except its own controller and gateway.

## Controller rules

- One method = one service call.
- Parse input with a zod schema from `@tycoon/shared`. Use a small
  `ZodValidationPipe` in `common/`. Do not write `if (!body.x) throw`.
- Guard with `@UseGuards(JwtAuthGuard)` for user routes. Admin routes use
  `AdminGuard` and `AdminRoleGuard` with `@Roles(...)`. A route that works on
  the caller's own data takes the user id from the token, never from the body.
- Return a plain object with `camelCase` keys. Never return a Prisma model with
  `password_hash` or `token_hash` in it, or a column the game design marks as
  hidden. Use a `toView()` mapper.
- Set the route path so the final URL matches `docs/api.md` exactly.

## Service rules

- No `Request`, `Response`, or socket in a service signature.
- Throw `AppError` from `common/errors.ts` with a code from
  `docs/constants.md`. The global filter turns it into `{ code, message }`.
- A write opens one transaction with the shape in `docs/backend-database.md`
  §3. No other write pattern.
- The action service returns the new view; the gateway emits it after commit.
- Log at `debug` for an applied action, `warn` for a rejected one, `error` for an
  exception. Never log a token, a password, or a hidden value.

## Gateway rules

- Namespace `/game`. Authenticate in `handleConnection` with
  `handshake.auth.token`. On failure, `socket.disconnect(true)` after
  `socket.emit('error', ...)`.
- Validate every payload with a shared schema. On bad payload, emit `error` with
  `VALIDATION_FAILED` and return.
- Call a service for every state change. The gateway holds no game state.
- Emit to the socket room (`user:<id>`), never to a raw socket id, unless the
  game design adds a shared room.
- The socket is one-way for state. Do not add acks and do not accept a command
  on the socket (`docs/api.md` §7).

## Errors and status

Use the table in `docs/constants.md` §8. Do not invent a code. If you need a new
code, add it to `packages/shared/src/errors.ts` and to the doc in one change.

## Check before you finish

- `pnpm --filter api typecheck` passes.
- The focused spec for the changed service passes.
- If you added an endpoint or event, `docs/api.md` has the exact path, body,
  and result.
- If you changed a query or a transaction, `docs/backend-database.md` still
  matches.
- If the change affects the client, `docs/client-server.md` still matches.

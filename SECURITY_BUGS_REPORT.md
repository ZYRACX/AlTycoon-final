# Security bugs report — authentication and authorization

Date: 2026-12-10
Scope: the account system (username and password), sessions, tokens, the auth
guard, and the admin panel. The game logic does not exist yet.

How I checked: I read the code, and I sent live requests to the api on
`127.0.0.1:3000`. I also read the PostgreSQL settings. The live checks are
marked "checked live".

Severity: **high** = fix before any other user can reach the app;
**medium** = fix before a deploy; **low** = fix when you can.

---

## Summary

| ID | Severity | Area | Bug | Status |
| -- | -------- | ---- | --- | ------ |
| H1 | high | login | No rate limit and no lockout. Unlimited password guesses. | fixed |
| H2 | high | database | Weak database passwords, and the app role can create databases. | open (the user asked to skip it) |
| H3 | high | sessions | A ban does not stop the access token. | fixed |
| M1 | medium | sessions | No maximum lifetime for a session. A stolen refresh token can live forever. | fixed |
| M2 | medium | passwords | The password hash cost is below current guidance. | fixed |
| M3 | medium | login | A login with an unknown name runs a full password hash. With no rate limit this is a CPU attack. | fixed by H1 (the limit now holds the work down) |
| M4 | medium | register | The register route tells if a username exists. | accepted and limited |
| M5 | medium | http | No security headers, and `X-Powered-By: Express` is exposed. | fixed |
| M6 | medium | http | Auth responses can be cached. There is no `Cache-Control: no-store`. | fixed |
| M7 | medium | passwords | The only password rule is 8 characters. No check against a common-password list. | fixed |
| M8 | medium | guests | Anyone can make unlimited guest accounts. Nothing deletes them. | fixed |
| L1 | low | sessions | Expired and revoked session rows are never deleted. | fixed |
| L2 | low | logs | An unexpected error is logged with the full stack, and can include row values. | fixed |
| L3 | low | cookies | The `Secure` flag depends on `NODE_ENV`. There is no `__Host-` prefix. | part fixed: `Secure` is on outside development. The `__Host-` prefix is not used, because the cookie has a narrow path and the app runs on one origin |
| L4 | low | errors | Nest error messages go to the client unchanged. | fixed |
| L5 | low | csrf | `/auth/refresh` has no CSRF token. It is safe only while the cookie is `SameSite=Lax`. | fixed: a write from another origin is refused |
| L6 | low | database | PostgreSQL listens on all network cards, with SSL off. | open (database settings, not touched) |
| L7 | low | database | The `tycoon` role can create databases (needed only for `migrate dev`). | open (it is needed by `migrate dev`) |
| L8 | low | socket | The game socket has no handshake check yet. | fixed |

Nothing critical was found. There is no SQL injection, no password or token in
a log line by design, and no way to become an admin through the api.

---

## H1. No rate limit and no lockout on login

**Where:** `apps/api/src/modules/auth/auth.controller.ts` (`POST /auth/login`),
`apps/api/package.json` (no `@nestjs/throttler`), and this line in
`docs/api.md` §10: "`/auth/*` — 10 per minute per IP".

**What happens:** The api accepts an unlimited number of login attempts. The
document promises a limit that the code does not have.

**Checked live:** 15 wrong logins in a row gave `401` fifteen times. No `429`,
no `Retry-After` header. Each attempt took about 35 ms, so a script can try
thousands per minute. A username with a weak password can be guessed.

**Fix:** Add `@nestjs/throttler` with a global guard and a stricter rule on
`/auth/*` (for example 10 per minute per IP and 5 per minute per username).
Add a per-account counter in the database: after 10 failed logins, refuse for
15 minutes, and show the same generic message. Log the failure count, not the
password.

---

## H2. Weak database passwords and a wide app role

**Where:** the local PostgreSQL install, and the `DATABASE_URL` in
`apps/api/.env`.

**What happens:**
- The `tycoon` role has a 5-character password. The `postgres` superuser uses
  the word `admin`.
- `tycoon` has the `CREATEDB` right. The app does not need it; only
  `prisma migrate dev` does (for the shadow database).
- PostgreSQL listens on every network card (`listen_addresses = '*'`), with SSL
  off.

`pg_hba.conf` allows host connections only from `127.0.0.1` and `::1` with
`scram-sha-256`, so a remote host is refused today. That one file is the only
thing between the network and a 5-character password.

**Fix:** Give both roles long random passwords. Keep `CREATEDB` off the app
role; use a separate migration role, or grant the right only while you run
`migrate dev`. Set `listen_addresses = 'localhost'`. Keep SSL off only while
everything is on one machine and say so in the notes.

---

## H3. A ban or a logout does not stop the access token

**Where:** `apps/api/src/modules/auth/jwt-auth.guard.ts`,
`apps/api/src/modules/auth/auth.service.ts` (`me`), and
`docs/api.md` §12 (it admits this).

**What happens:** The guard checks only the signature and the expiry of the
token. It does not read the `user` table. So:
- A banned user keeps every open tab working for up to `ACCESS_TOKEN_TTL_S`
  (15 minutes). The ban revokes the refresh sessions, so the user cannot renew,
  but the current token is still good.
- After `POST /auth/logout`, the same token still works for up to 15 minutes.
- `GET /auth/me` answers `200` for a banned user.

**Fix:** In the guard, after the token check, read the row
(`select banned_at, is_admin`) and refuse a banned user with
`403 ACCOUNT_BANNED`. Cache the result for a few seconds if the query costs too
much. Shorten `ACCESS_TOKEN_TTL_S` to 300 if you want less exposure.

---

## M1. No maximum lifetime for a session

**Where:** `apps/api/src/modules/auth/auth.service.ts` (`refresh`),
`apps/api/src/modules/auth/token.service.ts` (`createSession`).

**What happens:** Every refresh revokes the old row and makes a new one with a
new 7-day expiry. A stolen refresh token can be renewed forever if the thief
uses it at least once a week. There is no "session start" date and no absolute
limit.

**Fix:** Keep the first session start in the row (or in the token as `auth_time`)
and refuse a refresh after, for example, 30 days. Ask the user to sign in again.

---

## M2. Password hash cost is below guidance

**Where:** `packages/shared/src/constants.ts` (`SCRYPT_PARAMS`:
`N=16384, r=8, p=1`), used by `apps/api/src/common/password.ts`.

**What happens:** 16 MiB of memory per hash. OWASP's current minimum for scrypt
is `N=2^17, r=8, p=1` (128 MiB), with `N=2^14` accepted only as a fallback.
The hash format stores `N`, `r` and `p`, so you can raise the cost without
breaking old hashes: a login can re-hash with the new cost when the stored
parameters are lower.

**Fix:** Raise to `N=131072, r=8, p=1` and measure the login time. Add the
re-hash-on-login step so old rows move up.

---

## M3. Login is a CPU amplifier for unknown usernames

**Where:** `apps/api/src/modules/auth/auth.service.ts` (`login`: `await
hashPassword(input.password)` when the user is missing).

**What happens:** This is the right idea for timing, but it makes every request
that names a missing user cost one full password hash. Together with H1, one
client can use a lot of CPU with requests that can never succeed.

**Fix:** Fix H1 first. Keep a fixed dummy hash in the module and verify against
that instead of hashing, or cap the total login work with a queue.

---

## M4. The register route tells if a username exists

**Where:** `apps/api/src/modules/auth/auth.service.ts` (`register`),
`packages/shared/src/errors.ts` (`USERNAME_TAKEN`, 409).

**What happens:** `409 USERNAME_TAKEN` says "this name is taken". A script can
test a list of names and learn which accounts exist. The login route does this
correctly with one message for both cases.

**Fix:** Accept the small loss of comfort: answer `201` with a generic
"check your details" step, or add the rate limit from H1 and keep the message.
For a game, 409 is an acceptable choice if it is rate limited — write the
reason in `docs/api.md`.

---

## M5. No security headers

**Where:** `apps/api/src/main.ts` (no `helmet`).

**Checked live:** a login response has only `X-Powered-By: Express`,
`Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials`. There is
no `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options` or `Strict-Transport-Security`.

**What happens:** The api tells an attacker that it is Express. A browser that
opens an api answer directly gets no protection against sniffing or framing.

**Fix:** `app.use(helmet())`, and `app.disable("x-powered-by")`. The web app is
served by Vite in dev, so add the headers there too, or a reverse proxy later.

---

## M6. Auth responses can be cached

**Checked live:** the login answer has no `Cache-Control` header.

**What happens:** A shared cache or a browser back button can store a body that
holds an access token.

**Fix:** Set `Cache-Control: no-store` on every `/auth/*` answer, and on the
admin routes.

---

## M7. Weak password rule

**Where:** `packages/shared/src/schemas/auth.ts` (`PasswordSchema`), and
`docs/constants.md` (`PASSWORD_MIN = 8`).

**What happens:** Any string of 8 to 72 characters is accepted, including
`aaaaaaaa` and the player's own username. There is no check against a list of
common passwords, and no rule that stops the password from being the username.

**Fix:** Keep the 8-character minimum, add: not equal to the username, not in a
small list of common passwords (a few hundred entries in the shared package),
and a length bonus is optional. Do not add complex character rules; length is
stronger.

---

## M8. Unlimited guest accounts

**Where:** `apps/api/src/modules/auth/auth.controller.ts` (`POST /auth/guest`),
`apps/api/src/modules/auth/auth.service.ts` (`guest`).

**What happens:** One request makes one user row and one session row, with no
limit, no captcha and no cleanup. `GUEST_TTL_DAYS` exists in the constants but
no job uses it.

**Fix:** Rate limit the route (see H1), and add a scheduled job that deletes
guests older than `GUEST_TTL_DAYS` with no session in the last day. If you do
not need guests yet, disable the route until stage 4.

---

## L1. Session rows are never deleted

**Where:** `apps/api/src/prisma/schema.prisma` (`Session`), no cleanup job.

**What happens:** Every login and every refresh adds a row. Rows stay after the
expiry and after the revoke. The table only grows, and the admin screen shows
the last 20.

**Fix:** A daily job: `delete from session where expires_at < now() - interval
'30 days'`. Keep the moderation log; that one is history.

---

## L2. Error stacks in the log can hold user data

**Where:** `apps/api/src/common/filters/all-exceptions.filter.ts`.

**What happens:** An unexpected error is logged with its stack. A Prisma error
can carry the query parameters. Today the auth queries hold no password (the
hash is computed before the query), but a later query can carry a token.

**Fix:** Log the code, the request id and the route, not the raw object. Keep
the stack in development only.

---

## L3. Cookie flags depend on one environment variable

**Where:** `apps/api/src/modules/auth/auth.controller.ts`
(`setRefreshCookie`).

**What happens:** `secure: NODE_ENV === "production"`. If the app runs with
`NODE_ENV` unset, or over plain HTTP in production, the refresh cookie moves in
clear text. The name has no `__Host-` prefix, so a subdomain can set a cookie
with the same name on a parent path.

**Fix:** Always set `secure: true` outside local development, use
`__Host-refresh_token` with `path=/`, and refuse to boot in production when
`CORS_ORIGIN` is not `https`.

---

## L4. Nest error messages reach the client

**Where:** `apps/api/src/common/filters/all-exceptions.filter.ts` (the
`HttpException` branch returns `exception.message`).

**What happens:** Nest's own errors, such as `Cannot GET /api/v1/foo`, come back
as they are. This is small information about the routes.

**Fix:** Return `DEFAULT_ERROR_MESSAGE[code]` for every `HttpException` too, and
log the real text.

---

## L5. No CSRF token on the refresh route

**Where:** `apps/api/src/modules/auth/auth.controller.ts` (`POST
/auth/refresh`, cookie path `/api/v1/auth`, `SameSite=Lax`).

**What happens:** This is safe today: a cross-site `POST` does not send a
`Lax` cookie, and the cookie is limited to the auth path. It stops being safe
the moment the cookie becomes `SameSite=None` (a different web origin), which a
deployment may need.

**Fix:** Before any cross-site deploy, add a double-submit CSRF token or switch
to a same-site proxy. Write the rule in `docs/client-server.md` §8.

---

## L6. PostgreSQL listens on every network card

**Checked live:** `show listen_addresses` → `*`, `show ssl` → `off`.
`pg_hba.conf` allows only `127.0.0.1` and `::1`.

**What happens:** Today the connection is refused before the password check.
The listening socket is still open, and one careless line in `pg_hba.conf`
opens a 5-character password to the local network.

**Fix:** `listen_addresses = 'localhost'` in `postgresql.conf`, then restart
the service. Re-check `pg_hba.conf` after every edit.

---

## L7. The app role can create databases

**Checked live:** `tycoon` has `rolsuper = false` and `rolcreatedb = true`.

**What happens:** If the app or its credentials are used by an attacker, that
person can make databases and fill the disk. The right is not needed at run
time.

**Fix:** `ALTER ROLE tycoon NOCREATEDB;` after the last local `migrate dev`.
For a deploy, run migrations with a separate role that has the right.

---

## L8. The game socket has no handshake check yet

**Where:** `apps/api/src/modules/game/game.gateway.ts` (an empty gateway).

**What happens:** No risk now, because the socket does nothing and pushes
nothing. The moment stage 4 adds `state:patch`, the socket must check the same
access token, or one player can see another player's state.

**Fix:** Keep `docs/api.md` §7 as the rule: read `handshake.auth.token`, verify
it with `TokenService`, put the socket in room `user:<id>`, and close with code
`4401` on a bad token. Add a test for a bad token at the same time.

---

## What is already good

These parts are correct. Keep them.

- Passwords: scrypt with a random 16-byte salt per password, constant-time
  compare, hash format that carries its own parameters. The hash is never
  selected by any route, and `toUserView` drops it.
- Login answers one message for a wrong name and a wrong password, and does the
  same work in both cases.
- The access token lives in memory only in the web app. The refresh token is
  `httpOnly`, `SameSite=Lax`, and limited to `/api/v1/auth`.
- A refresh rotates the session row and revokes the old one. A replayed old
  cookie answers `401` (I checked this in the earlier session).
- The JWT secret must be 32+ characters in production, and `env.ts` refuses to
  start if one is missing. `alg: none` is refused by the library.
- The admin check reads `is_admin` from the database on every call, so a
  removed admin loses the panel at once. An admin cannot be banned, and cannot
  ban their own account. A ban revokes all open sessions at once.
- Every input passes a zod schema; Prisma uses parameters, so there is no SQL
  injection. The body limit is 16 kb.
- CORS answers only the configured origin. I sent a request from
  `http://evil.example` and got no allow header.
- `.env` is in `.gitignore`; no secret is in the repository.

---

## What the fixes changed

| Area | File | Change |
| ---- | ---- | ------ |
| Login limit | `apps/api/src/modules/auth/auth-rate-limit.guard.ts`, `common/rate-limit.ts` | `AUTH_RATE_PER_MIN` per address, `429` with `Retry-After` |
| Lockout | `apps/api/src/modules/auth/auth.service.ts`, `common/rate-limit.ts` | `LOGIN_MAX_FAILURES` failed logins lock a username for `LOGIN_LOCKOUT_S` |
| Ban at once | `apps/api/src/modules/auth/jwt-auth.guard.ts`, `admin.guard.ts` | the guard reads `banned_at` and answers `403 ACCOUNT_BANNED` |
| Session age | `prisma/schema.prisma`, `token.service.ts`, `auth.service.ts` | `session.started_at` plus `SESSION_ABSOLUTE_TTL_S` |
| Hash cost | `packages/shared/src/constants.ts`, `common/password.ts` | `N=131072`, `maxmem` 256 MiB, re-hash on login when the stored cost is lower |
| Dummy hash | `apps/api/src/modules/auth/auth.service.ts` | one fixed hash instead of a new hash per unknown name |
| Password rules | `packages/shared/src/schemas/auth.ts` | not the username, not common, not one character repeated |
| Guest and session cleanup | `apps/api/src/modules/auth/cleanup.service.ts` | one job each `CLEANUP_INTERVAL_MS` |
| Headers and cache | `apps/api/src/common/security.ts`, `main.ts`, `apps/web/vite.config.ts` | security headers, no `X-Powered-By`, `no-store` on `/auth` and `/admin` |
| CSRF | `apps/api/src/common/security.ts` | a write with a foreign `Origin` gets `403` |
| Error text | `apps/api/src/common/filters/all-exceptions.filter.ts` | fixed messages to the client, the real text to the log |
| Socket | `apps/api/src/modules/game/game.gateway.ts` | the handshake checks the token and joins `user:<id>` |

Tests: `auth-rate-limit.guard.spec.ts`, `cleanup.service.spec.ts`,
`password-policy.spec.ts`, plus new cases in `auth.service.spec.ts`,
`jwt-auth.guard.spec.ts`, `admin.guard.spec.ts`, `password.spec.ts` and
`all-exceptions.filter.spec.ts`.

## Suggested order

1. H1 (rate limit and lockout), H3 (check the ban in the guard).
2. H2 and L6, L7 (database passwords and listening).
3. M1, M2, M3 (session lifetime, hash cost, login work).
4. M5, M6 (helmet, no-store).
5. M4, M7, M8 and the low items before a deploy.

## Not checked here

- Brute force through the web socket, because it has no handler yet.
- Password reset and email, because they do not exist.
- A real HTTPS deployment, a reverse proxy, and its cookie behaviour.
- Load and timing under parallel logins; the 35 ms number is one request at a
  time on this machine.

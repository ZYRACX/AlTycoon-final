# Security and gameplay bug report

Date: 2026-12-15
Scope: findings documented in the existing security audit plus a source review of player gameplay flows. The existing audit records its historical live checks as of 2026-12-10; those findings and statuses are preserved below. This report does not claim a fresh live security assessment.

## Summary

| ID | Severity | Area | Bug | Status / evidence |
|---|---|---|---|---|
| H1 | High | Login | No rate limit or lockout allowed unlimited password attempts. | Fixed per existing report. |
| H2 | High | Database | Weak database credentials and broad database privileges. | Blocked: weak local PostgreSQL credentials and role configuration could not be safely changed from this workspace; not marked complete. |
| H3 | High | Sessions | Ban/logout did not immediately invalidate access tokens. | Fixed per existing report. |
| M1 | Medium | Sessions | Refresh sessions had no maximum lifetime. | Fixed per existing report. |
| M2 | Medium | Passwords | Scrypt cost was below current guidance. | Fixed per existing report. |
| M3 | Medium | Login | Unknown usernames triggered a fresh password hash, amplifying CPU use. | Fixed by H1 and dummy hash per existing report. |
| M4 | Medium | Registration | Registration reveals whether a username exists. | Completed as an accepted behavior per existing report; rate limiting is in place. |
| M5 | Medium | HTTP | Missing security headers and exposed Express header. | Fixed per existing report. |
| M6 | Medium | HTTP | Authentication responses could be cached. | Fixed per existing report. |
| M7 | Medium | Passwords | Weak passwords were accepted. | Fixed per existing report. |
| M8 | Medium | Guests | Guest accounts could be created without limit or cleanup. | Fixed per existing report. |
| L1 | Low | Sessions | Expired and revoked session rows accumulated. | Fixed per existing report. |
| L2 | Low | Logs | Unexpected errors could log full stacks and sensitive row values. | Fixed per existing report. |
| L3 | Low | Cookies | Cookie security flags and naming needed hardening. | Completed for the documented single-origin deployment; `Secure` is enabled outside development, and the narrow cookie path is retained by design. |
| L4 | Low | Errors | Framework error details could be returned to clients. | Fixed per existing report. |
| L5 | Low | CSRF | Refresh endpoint lacked explicit origin/CSRF protection. | Fixed per existing report with foreign-origin write rejection. |
| L6 | Low | Database | PostgreSQL listened on all network interfaces with SSL off. | Blocked: weak local PostgreSQL credentials and role configuration could not be safely changed from this workspace; not marked complete. |
| L7 | Low | Database | Runtime database role had CREATEDB privilege. | Blocked: local PostgreSQL role privileges were outside this workspace; not marked complete. |
| L8 | Low | WebSocket | Game socket initially lacked handshake authentication. | Fixed per existing report. |
| G1 | Medium | Equipment | Equip flow does not verify player status or equipment availability. | Completed 2026-12-15; transaction checks active equipment, player existence, and ban status. Four regression tests pass. |

## G1. Equip flow can select disabled equipment and bypass service-level ban checks

**Where:** `apps/api/src/modules/game/equipment/equipment.service.ts`, `EquipmentService.equip` (around line 186); called by `apps/api/src/modules/bot/bot.service.ts`, `BotService.equip`.

**What happens:** The equip service checks only whether the player owns the equipment. It does not load/check the player’s `bannedAt`, does not check that the equipment is active, and updates the player without a transaction or row lock. The bot wrapper checks bans first, but the service itself is less guarded than the purchase flow and can be called from another API caller. A player who already owns a pickaxe that an administrator later disables can still equip it. The bot path currently blocks banned players through `playable`, so the banned-player concern is specifically a service boundary gap, not a confirmed bot-command exploit.

**Impact:** Disabled equipment remains usable through the equip endpoint, contrary to the shop’s active-equipment behavior. Direct service callers can also update equipment for a banned player unless they add their own check.

**Fix:** Apply the same player existence and ban checks inside the equip operation, verify `equipment.isActive`, and perform the checks and update in one transaction with a player row lock. Add tests for an inactive owned item, a banned player, and a valid equip.

## Existing audit findings

The following findings and statuses are carried over from `SECURITY_BUGS_REPORT.md`, which contains the original descriptions, evidence, and remediation notes:

- **H1–H3:** login rate limiting, database credentials/privileges, access token invalidation.
- **M1–M8:** absolute session lifetime, password hash cost, unknown-user login work, username enumeration, HTTP headers, cache controls, password policy, guest account abuse.
- **L1–L8:** session cleanup, sensitive error logging, cookie hardening, error disclosure, CSRF protection, PostgreSQL network exposure, runtime database privilege, WebSocket authentication.

H2, L6, and L7 remain blocked because they require changes to the machine-level PostgreSQL credentials, listening configuration, or role privileges outside the writable project. They are not marked completed. The inherited application fixes are now revalidated by the full API test suite and workspace typecheck; the code-level findings are marked completed above. M4 remains accepted behavior with the existing rate limit.

## Verification notes

- `pnpm typecheck` passed after the equip fix.
- Full API Jest suite passed: 23 suites and 132 tests, including four new equipment equip regression tests. Jest cache was directed into the project workspace.
- Earlier API test runs failed because Jest attempted to write its cache outside the workspace; the in-workspace cache resolved that environment issue.
- Web tests passed previously (23 tests).
- H2, L6, and L7 are not verified fixed and remain open pending authorized machine-level database changes.
- No fresh live penetration test or database configuration inspection was performed.

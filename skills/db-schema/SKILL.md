---
name: db-schema
description: Change the PostgreSQL schema with Prisma (apps/api/prisma). Use for a new table, column, enum, index, or migration.
---

# Skill: db-schema

Read `docs/database.md` first. It is the source of truth for tables.

## Steps

1. Change `apps/api/prisma/schema.prisma`.
   - Model `PascalCase` with `@@map("snake_case")`. Field `camelCase` with
     `@map("snake_case")`.
   - Add `id String @id @default(uuid()) @db.Uuid`,
     `createdAt DateTime @default(now()) @db.Timestamptz`,
     `updatedAt DateTime @updatedAt @db.Timestamptz`.
   - Use a Postgres enum for a fixed set. Use a narrow `@db.Char(n)` only when
     the game design fixes the length.
2. Make the migration:

   ```
   pnpm --filter api prisma migrate dev --name describe_the_change
   ```

   Read the generated SQL. Check that it does not drop data.
3. Update `docs/database.md` in the same change: column table, index, enum.
4. Update the zod schema and the view mapper in `@tycoon/shared` if the API
   shape changes.
5. If the change affects a query, add the index in the same migration.

## Rules

- No game table before `docs/game-design.md` defines what it stores.
- Never edit an applied migration. Add a new one.
- New columns are nullable, have a default, or get a backfill in the same
  migration.
- No `enum` changes that remove a value in use. Add the new value, migrate the
  data, then remove in a later change.
- A column the client must not see is dropped in the view mapper, not by
  hoping the client ignores it.
- Guest cleanup is a scheduled job. Do not delete rows by hand.

## Check before you finish

- `pnpm --filter api prisma migrate status` shows no pending migration.
- `pnpm --filter api prisma generate` succeeds.
- The api typecheck passes.

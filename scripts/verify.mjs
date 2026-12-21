import { spawnSync } from "node:child_process";

// Local checks that must pass before a push. Also used by the pre-push hook.
const steps = [
  ["build shared", "pnpm", ["--filter", "@tycoon/shared", "build"]],
  ["validate Prisma schema", "pnpm", ["--filter", "@tycoon/api", "exec", "prisma", "validate"]],
  ["typecheck", "pnpm", ["typecheck"]],
  ["tests", "pnpm", ["test"]],
];

for (const [label, command, args] of steps) {
  console.log(`\n[verify] ${label}...`);
  const result = spawnSync([command, ...args].join(" "), {
    stdio: "inherit",
    shell: true,
    env: {
      ...process.env,
      // prisma validate only reads the schema; it does not connect to a database.
      DATABASE_URL:
        process.env.DATABASE_URL ?? "postgresql://verify:verify@127.0.0.1:5432/verify",
    },
  });
  if (result.error) {
    console.error(`[verify] ${label} could not start:`, result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\n[verify] Failed at: ${label}`);
    process.exit(result.status ?? 1);
  }
}

console.log("\n[verify] All local checks passed.");

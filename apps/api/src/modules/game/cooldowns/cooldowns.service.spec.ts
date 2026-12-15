import { describe, expect, it, jest } from "@jest/globals";
import { AppError } from "../../../common/errors/app-error";
import { CooldownsService } from "./cooldowns.service";

type Fn = ReturnType<typeof jest.fn>;

async function catchError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  return undefined;
}

function makeTx(findUnique: Fn, upsert: Fn = jest.fn(async () => ({}))) {
  return {
    cooldown: { findUnique, upsert },
  };
}

const NOW = new Date("2026-12-15T10:00:00.000Z");

describe("CooldownsService.consume", () => {
  it("rejects an active cooldown with the remaining seconds and writes nothing", async () => {
    const findUnique = jest.fn(async () => ({
      expiresAt: new Date("2026-12-15T10:00:25.000Z"),
    }));
    const upsert = jest.fn(async () => ({}));
    const service = new CooldownsService();

    const error = await catchError(() =>
      service.consume(makeTx(findUnique, upsert) as never, "p1", "MINING", NOW, 30),
    );

    expect((error as AppError).code).toBe("COOLDOWN_ACTIVE");
    expect((error as AppError).retryAfterS).toBe(25);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("sets a fresh expiry when no cooldown is active", async () => {
    const findUnique = jest.fn(async () => ({
      expiresAt: new Date("2026-12-15T09:00:00.000Z"),
    }));
    const upsert = jest.fn(async () => ({}));
    const service = new CooldownsService();

    const expiresAt = await service.consume(
      makeTx(findUnique, upsert) as never,
      "p1",
      "MINING",
      NOW,
      30,
    );

    expect(expiresAt.toISOString()).toBe("2026-12-15T10:00:30.000Z");
    const calls = upsert.mock.calls as unknown as [{ update: { expiresAt: Date } }][];
    expect(calls[0]?.[0]?.update.expiresAt.toISOString()).toBe("2026-12-15T10:00:30.000Z");
  });
});

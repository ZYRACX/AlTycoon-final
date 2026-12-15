import { describe, expect, it, jest } from "@jest/globals";
import { DEFAULT_ERROR_MESSAGE } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import type { PrismaService } from "../../prisma/prisma.service";
import { HealthController } from "./health.controller";

type Fn = ReturnType<typeof jest.fn>;

function makeController(queryRaw: Fn): HealthController {
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  return new HealthController(prisma);
}

describe("HealthController", () => {
  it("answers ok when the database answers", async () => {
    const queryRaw = jest.fn(async () => [{ "?column?": 1 }]);
    const controller = makeController(queryRaw);

    await expect(controller.check()).resolves.toEqual({ status: "ok", db: "up" });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("throws UNAVAILABLE with 503 when the database fails", async () => {
    const queryRaw = jest.fn(async () => {
      throw new Error("connect ECONNREFUSED");
    });
    const controller = makeController(queryRaw);

    let error: unknown;
    try {
      await controller.check();
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("UNAVAILABLE");
    expect((error as AppError).status).toBe(503);
    expect((error as AppError).message).toBe(DEFAULT_ERROR_MESSAGE.UNAVAILABLE);
  });
});

import { Injectable } from "@nestjs/common";
import type { CooldownAction } from "@prisma/client";
import { AppError } from "../../../common/errors/app-error";
import type { Tx } from "../game.types";

@Injectable()
export class CooldownsService {
  // Locks the cooldown row for the player and action, then sets a fresh expiry.
  // Throws COOLDOWN_ACTIVE with the remaining seconds when the old one is active.
  async consume(
    tx: Tx,
    playerId: string,
    action: CooldownAction,
    now: Date,
    cooldownSeconds: number,
  ): Promise<Date> {
    const existing = await tx.cooldown.findUnique({
      where: { playerId_action: { playerId, action } },
    });

    if (existing && existing.expiresAt.getTime() > now.getTime()) {
      const retryAfterS = Math.max(
        1,
        Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 1000),
      );
      throw new AppError(
        "COOLDOWN_ACTIVE",
        `Wait ${retryAfterS} seconds before you do this again.`,
        { retryAfterS, expiresAt: existing.expiresAt.toISOString() },
        { retryAfterS },
      );
    }

    const expiresAt = new Date(now.getTime() + cooldownSeconds * 1000);
    await tx.cooldown.upsert({
      where: { playerId_action: { playerId, action } },
      create: { playerId, action, expiresAt },
      update: { expiresAt },
    });
    return expiresAt;
  }

  async remainingS(tx: Tx, playerId: string, action: CooldownAction, now: Date): Promise<number> {
    const row = await tx.cooldown.findUnique({
      where: { playerId_action: { playerId, action } },
    });
    if (!row) return 0;
    return Math.max(0, Math.ceil((row.expiresAt.getTime() - now.getTime()) / 1000));
  }
}

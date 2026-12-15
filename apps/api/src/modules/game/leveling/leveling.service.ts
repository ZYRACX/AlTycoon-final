import { Injectable } from "@nestjs/common";
import { XP_PER_LEVEL_BASE } from "@tycoon/shared";

export type XpResult = {
  level: number;
  xp: number;
  xpToNext: number;
  leveledUp: boolean;
};

// Pure progression rules. Required XP for the next level = base * current level.
@Injectable()
export class LevelingService {
  requiredXp(level: number, base: number = XP_PER_LEVEL_BASE): number {
    return Math.max(1, Math.floor(base)) * Math.max(1, Math.floor(level));
  }

  xpToNext(level: number, base: number = XP_PER_LEVEL_BASE): number {
    return this.requiredXp(level, base);
  }

  applyXp(level: number, xp: number, gained: number, base: number = XP_PER_LEVEL_BASE): XpResult {
    let nextLevel = Math.max(1, Math.floor(level));
    let remaining = Math.max(0, Math.floor(xp)) + Math.max(0, Math.floor(gained));
    const startLevel = nextLevel;

    // The loop is bounded by the XP gained; a bad config cannot loop forever.
    let guard = 0;
    while (remaining >= this.requiredXp(nextLevel, base) && guard < 100_000) {
      remaining -= this.requiredXp(nextLevel, base);
      nextLevel += 1;
      guard += 1;
    }

    return {
      level: nextLevel,
      xp: remaining,
      xpToNext: this.requiredXp(nextLevel, base),
      leveledUp: nextLevel > startLevel,
    };
  }
}

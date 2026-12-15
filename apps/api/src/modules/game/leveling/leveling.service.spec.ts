import { describe, expect, it } from "@jest/globals";
import { LevelingService } from "./leveling.service";

describe("LevelingService", () => {
  const leveling = new LevelingService();

  it("needs base * current level XP for the next level", () => {
    expect(leveling.requiredXp(1, 100)).toBe(100);
    expect(leveling.requiredXp(4, 100)).toBe(400);
  });

  it("keeps XP below the threshold and reports no level up", () => {
    expect(leveling.applyXp(1, 0, 10, 100)).toEqual({
      level: 1,
      xp: 10,
      xpToNext: 100,
      leveledUp: false,
    });
  });

  it("levels up once and carries the rest of the XP", () => {
    expect(leveling.applyXp(1, 95, 10, 100)).toEqual({
      level: 2,
      xp: 5,
      xpToNext: 200,
      leveledUp: true,
    });
  });

  it("can cross more than one level at once", () => {
    const result = leveling.applyXp(1, 0, 350, 100);
    expect(result.level).toBe(3);
    expect(result.xp).toBe(50);
    expect(result.xpToNext).toBe(300);
    expect(result.leveledUp).toBe(true);
  });

  it("does not allow a negative gain to lower the level", () => {
    expect(leveling.applyXp(3, 50, -100, 100)).toEqual({
      level: 3,
      xp: 50,
      xpToNext: 300,
      leveledUp: false,
    });
  });
});

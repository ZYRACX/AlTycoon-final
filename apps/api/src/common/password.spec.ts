import { describe, expect, it } from "@jest/globals";
import { SCRYPT_PARAMS } from "@tycoon/shared";
import { hashPassword, needsRehash, verifyPassword } from "./password";

describe("password hashing", () => {
  it("stores a scrypt hash, not the password", async () => {
    const hash = await hashPassword("correct-horse");

    expect(hash).not.toContain("correct-horse");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash.split("$")).toHaveLength(6);
  });

  it("makes a different hash for the same password twice", async () => {
    const first = await hashPassword("correct-horse");
    const second = await hashPassword("correct-horse");

    expect(first).not.toBe(second);
  });

  it("accepts the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct-horse");

    await expect(verifyPassword("correct-horse", hash)).resolves.toBe(true);
    await expect(verifyPassword("correct-hors", hash)).resolves.toBe(false);
    await expect(verifyPassword("", hash)).resolves.toBe(false);
  });

  it("uses the current scrypt cost", async () => {
    const hash = await hashPassword("correct-horse");
    const parts = hash.split("$");

    expect(parts[1]).toBe(String(SCRYPT_PARAMS.N));
    expect(parts[2]).toBe(String(SCRYPT_PARAMS.r));
    expect(needsRehash(hash)).toBe(false);
  });

  it("asks for a new hash when the stored cost is lower", () => {
    const old = `scrypt$16384$8$1$${Buffer.alloc(16, 1).toString("base64")}$${Buffer.alloc(64, 2).toString("base64")}`;

    expect(needsRehash(old)).toBe(true);
    expect(needsRehash(null)).toBe(false);
    expect(needsRehash("plain-text")).toBe(false);
  });

  it("returns false for a missing or damaged hash", async () => {
    await expect(verifyPassword("anything", null)).resolves.toBe(false);
    await expect(verifyPassword("anything", "")).resolves.toBe(false);
    await expect(verifyPassword("anything", "plain-text")).resolves.toBe(false);
    await expect(verifyPassword("anything", "scrypt$1$2$3$bad$bad")).resolves.toBe(false);
  });
});

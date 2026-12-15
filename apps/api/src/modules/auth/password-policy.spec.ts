import { describe, expect, it } from "@jest/globals";
import { LoginSchema, RegisterSchema } from "@tycoon/shared";

// The password rules of docs/constants.md §3. See SECURITY_BUGS_REPORT.md M7.
describe("RegisterSchema password rules", () => {
  it("accepts a normal password", () => {
    const result = RegisterSchema.safeParse({ username: "ann", password: "a-long-password-9" });

    expect(result.success).toBe(true);
  });

  it("rejects a password that is the username", () => {
    const result = RegisterSchema.safeParse({ username: "ann", password: "ann" });

    expect(result.success).toBe(false);
  });

  it("rejects a common password", () => {
    const result = RegisterSchema.safeParse({ username: "ann", password: "password123" });

    expect(result.success).toBe(false);
  });

  it("rejects one character again and again", () => {
    const result = RegisterSchema.safeParse({ username: "ann", password: "aaaaaaaa" });

    expect(result.success).toBe(false);
  });

  it("rejects a password shorter than the minimum", () => {
    const result = RegisterSchema.safeParse({ username: "ann", password: "short12" });

    expect(result.success).toBe(false);
  });

  it("does not block a login with a common password", () => {
    // A login must answer 401, not 400, so the rule stays on register only.
    const result = LoginSchema.safeParse({ username: "ann", password: "password123" });

    expect(result.success).toBe(true);
  });
});

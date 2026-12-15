import { describe, expect, it } from "@jest/globals";
import { readCookie } from "./cookies";

describe("readCookie", () => {
  it("returns the value of the named cookie", () => {
    expect(readCookie("a=1; refresh_token=abc.def.ghi; b=2", "refresh_token")).toBe("abc.def.ghi");
  });

  it("returns null when the cookie is missing or the header is empty", () => {
    expect(readCookie(undefined, "refresh_token")).toBeNull();
    expect(readCookie("", "refresh_token")).toBeNull();
    expect(readCookie("other=1", "refresh_token")).toBeNull();
  });

  it("decodes a percent-encoded value", () => {
    expect(readCookie("refresh_token=a%2Eb", "refresh_token")).toBe("a.b");
  });

  it("matches the full name only", () => {
    expect(readCookie("xrefresh_token=no; refresh_token=yes", "refresh_token")).toBe("yes");
  });
});

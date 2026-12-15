import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setAccessToken } from "@/lib/api";
import { login, logout, refreshAccessToken, register } from "./api";

const fetchMock = vi.fn<(input: URL | RequestInfo, init?: RequestInit) => Promise<Response>>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const user = { id: "u1", username: "ann", displayName: "ann", isGuest: false };

function lastCall(): { url: URL; init: RequestInit } {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");
  const url = call[0] instanceof URL ? call[0] : new URL(String(call[0]));
  return { url, init: call[1] ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
});

describe("auth api", () => {
  it("registers with a username and a password, then keeps the access token", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ user, accessToken: "access-1", expiresIn: 900 }, 201),
    );

    const result = await register({ username: "ann", password: "long-password-1" });

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/auth/register")).toBe(true);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      username: "ann",
      password: "long-password-1",
    });
    expect(result.user.username).toBe("ann");
    expect(getAccessToken()).toBe("access-1");
  });

  it("signs in with a username and a password", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user, accessToken: "access-2", expiresIn: 900 }));

    await login({ username: "ann", password: "long-password-1" });

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/auth/login")).toBe(true);
    expect(JSON.parse(String(init.body))).toEqual({
      username: "ann",
      password: "long-password-1",
    });
    expect(getAccessToken()).toBe("access-2");
  });

  it("renews the access token from the cookie", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ accessToken: "access-3", expiresIn: 900 }));

    await expect(refreshAccessToken()).resolves.toBe("access-3");
    expect(getAccessToken()).toBe("access-3");
  });

  it("returns null when the cookie is gone", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "UNAUTHENTICATED", message: "Sign in first." }, 401),
    );

    await expect(refreshAccessToken()).resolves.toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it("clears the token on sign out", async () => {
    setAccessToken("access-4");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await logout();

    expect(getAccessToken()).toBeNull();
    expect(lastCall().url.pathname.endsWith("/auth/logout")).toBe(true);
  });
});

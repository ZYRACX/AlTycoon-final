import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "@/lib/api";
import { banUser, fetchUserDetail, searchUsers, unbanUser } from "./api";

const fetchMock = vi.fn<(input: URL | RequestInfo, init?: RequestInit) => Promise<Response>>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function lastCall(): { url: URL; init: RequestInit } {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");
  const url = call[0] instanceof URL ? call[0] : new URL(String(call[0]));
  return { url, init: call[1] ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => jsonResponse({ users: [] }));
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken("admin-token");
});

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
});

describe("admin api", () => {
  it("searches users with the query and the limit", async () => {
    await searchUsers({ query: "bo", limit: 20 });

    const { url, init, headers } = lastCall() as unknown as {
      url: URL;
      init: RequestInit;
      headers: Record<string, string>;
    };
    expect(url.pathname.endsWith("/admin/users")).toBe(true);
    expect(url.searchParams.get("query")).toBe("bo");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer admin-token");
    expect(headers).toBeUndefined();
  });

  it("reads one account", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: {}, sessions: [] }));

    await fetchUserDetail("user-1");

    expect(lastCall().url.pathname.endsWith("/admin/users/user-1")).toBe(true);
  });

  it("sends a ban with a trimmed reason", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: {}, sessions: [] }));

    await banUser("user-1", "  spam  ");

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/admin/users/user-1/ban")).toBe(true);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ reason: "spam" });
  });

  it("sends a ban without a reason", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: {}, sessions: [] }));

    await banUser("user-1", "   ");

    expect(JSON.parse(String(lastCall().init.body))).toEqual({});
  });

  it("sends an unban", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: {}, sessions: [] }));

    await unbanUser("user-1");

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/admin/users/user-1/unban")).toBe(true);
    expect(init.method).toBe("POST");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "@/lib/api";
import { fetchPlayers, fetchSystemAnalysis, updateSettings } from "./api";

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
  fetchMock.mockImplementation(async () => jsonResponse({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 }));
  vi.stubGlobal("fetch", fetchMock);
  setAccessToken("admin-token");
});

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
});

describe("game admin api", () => {
  it("passes player filters, sorting and pagination as query values", async () => {
    await fetchPlayers({
      query: "miner",
      level: 3,
      sortBy: "balance",
      sortDir: "desc",
      page: 2,
      pageSize: 20,
    });

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/admin/players")).toBe(true);
    expect(url.searchParams.get("query")).toBe("miner");
    expect(url.searchParams.get("level")).toBe("3");
    expect(url.searchParams.get("sortBy")).toBe("balance");
    expect(url.searchParams.get("sortDir")).toBe("desc");
    expect(url.searchParams.get("page")).toBe("2");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer admin-token");
  });

  it("passes the system analysis action and page as query values", async () => {
    await fetchSystemAnalysis({ action: "EXPLORATION", page: 2, pageSize: 25 });

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/admin/system-analysis/activity")).toBe(true);
    expect(url.searchParams.get("action")).toBe("EXPLORATION");
    expect(url.searchParams.get("page")).toBe("2");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer admin-token");
  });

  it("sends settings as a PATCH body", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));

    await updateSettings({ miningCooldownSeconds: 60, reason: "slower pace" });

    const { url, init } = lastCall();
    expect(url.pathname.endsWith("/admin/settings")).toBe(true);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      miningCooldownSeconds: 60,
      reason: "slower pace",
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_PREFIX, REQUEST_TIMEOUT_MS } from "@tycoon/shared";
import { ApiError, apiFetch, setAccessToken } from "./api";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

const fetchMock = vi.fn<(input: URL | RequestInfo, init?: RequestInit) => Promise<Response>>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  // A new Response for each call: a body can be read only once.
  fetchMock.mockImplementation(async () => jsonResponse({ ok: true }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
});

function lastRequest(): { url: URL; init: RequestInit; headers: Record<string, string> } {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");
  const url = call[0] instanceof URL ? call[0] : new URL(String(call[0]));
  const init = call[1] ?? {};
  return { url, init, headers: (init.headers ?? {}) as Record<string, string> };
}

describe("apiFetch", () => {
  it("calls the api under the shared prefix", async () => {
    await apiFetch("/health");

    const { url, init } = lastRequest();
    expect(url.toString()).toBe(`${BASE_URL}${API_PREFIX}/health`);
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("include");
  });

  it("adds the query values and skips undefined ones", async () => {
    await apiFetch("/state/events", { query: { since: 3, limit: 50, cursor: undefined } });

    const { url } = lastRequest();
    expect(url.searchParams.get("since")).toBe("3");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(url.searchParams.has("cursor")).toBe(false);
  });

  it("sends a JSON body with POST", async () => {
    const body = { actionId: "a", type: "build", payload: {}, expectedRevision: 1 };
    await apiFetch("/actions", { method: "POST", body });

    const { init, headers } = lastRequest();
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify(body));
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("adds the bearer token in memory and removes it again", async () => {
    setAccessToken("token-1");
    await apiFetch("/state");
    expect(lastRequest().headers.Authorization).toBe("Bearer token-1");

    setAccessToken(null);
    await apiFetch("/state");
    expect(lastRequest().headers.Authorization).toBeUndefined();
  });

  it("returns the parsed body", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: "ok", db: "up" }));

    await expect(apiFetch("/health")).resolves.toEqual({ status: "ok", db: "up" });
  });

  it("returns undefined for 204", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(apiFetch("/auth/logout", { method: "POST" })).resolves.toBeUndefined();
  });

  it("throws ApiError with the code from the error body", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "STALE_REVISION", message: "Your state is out of date. Read it again." }, 409),
    );

    const error = (await apiFetch("/actions", { method: "POST" }).catch(
      (caught: unknown) => caught,
    )) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("STALE_REVISION");
    expect(error.status).toBe(409);
    expect(error.message).toBe("Your state is out of date. Read it again.");
  });

  it("falls back to INTERNAL when the code is not known", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: "SOMETHING_NEW" }, 500));

    const error = (await apiFetch("/health").catch((caught: unknown) => caught)) as ApiError;

    expect(error.code).toBe("INTERNAL");
    expect(error.status).toBe(500);
  });

  it("falls back to INTERNAL when the error body is not JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));

    const error = (await apiFetch("/health").catch((caught: unknown) => caught)) as ApiError;

    expect(error.code).toBe("INTERNAL");
    expect(error.status).toBe(500);
  });

  it("sets a timeout signal when none is given", async () => {
    await apiFetch("/health");

    const { init } = lastRequest();
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
  });

  it("keeps a signal given by the caller", async () => {
    const controller = new AbortController();
    await apiFetch("/health", { signal: controller.signal });

    expect(lastRequest().init.signal).toBe(controller.signal);
  });
});

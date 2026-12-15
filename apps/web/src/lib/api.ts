import { API_PREFIX, ERROR_STATUS, REQUEST_TIMEOUT_MS, isErrorCode } from "@tycoon/shared";

const BASE_URL =
  import.meta.env.VITE_API_URL ??
  (typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3000");

// The access token lives in memory only. See docs/client-server.md §8.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

// The auth feature registers this once. On a 401 the wrapper renews the token
// one time and repeats the request. See docs/client-server.md §8.
type RefreshHandler = () => Promise<string | null>;
let refreshHandler: RefreshHandler | null = null;

export function setRefreshHandler(handler: RefreshHandler | null): void {
  refreshHandler = handler;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
};

// The only function that calls fetch. See docs/client-server.md §1.
export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
  isRetry = false,
): Promise<T> {
  const url = new URL(`${BASE_URL}${API_PREFIX}${path}`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 401 && !isRetry && refreshHandler && !path.startsWith("/auth/")) {
    const fresh = await refreshHandler().catch(() => null);
    if (fresh) return apiFetch<T>(path, options, true);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { code?: string; message?: string }
      | null;
    const code = body?.code && isErrorCode(body.code) ? body.code : "INTERNAL";
    throw new ApiError(code, body?.message ?? "Request failed.", ERROR_STATUS[code]);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

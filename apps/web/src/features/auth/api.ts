import type { AuthResult, LoginInput, RegisterInput, UserView } from "@tycoon/shared";
import { apiFetch, setAccessToken, setRefreshHandler } from "@/lib/api";

// The api functions of the auth feature. Only lib/api.ts calls fetch.
// Contract: docs/api.md §3.

export async function register(input: RegisterInput): Promise<AuthResult> {
  const result = await apiFetch<AuthResult>("/auth/register", { method: "POST", body: input });
  setAccessToken(result.accessToken);
  return result;
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const result = await apiFetch<AuthResult>("/auth/login", { method: "POST", body: input });
  setAccessToken(result.accessToken);
  return result;
}

// The refresh cookie does the work, so the body is empty. Only one refresh runs
// at a time: a second call waits for the first one (docs/client-server.md §8).
let pendingRefresh: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  if (!pendingRefresh) {
    pendingRefresh = runRefresh().finally(() => {
      pendingRefresh = null;
    });
  }
  return pendingRefresh;
}

async function runRefresh(): Promise<string | null> {
  try {
    const result = await apiFetch<{ accessToken: string; expiresIn: number }>("/auth/refresh", {
      method: "POST",
    });
    setAccessToken(result.accessToken);
    return result.accessToken;
  } catch {
    setAccessToken(null);
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>("/auth/logout", { method: "POST" });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe(): Promise<{ user: UserView }> {
  return apiFetch<{ user: UserView }>("/auth/me");
}

setRefreshHandler(refreshAccessToken);

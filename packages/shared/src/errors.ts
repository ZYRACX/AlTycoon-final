// Stable, machine-readable error codes.
// Mirror of docs/constants.md §8.

export const ERROR_CODES = [
  "VALIDATION_FAILED",
  "UNKNOWN_ACTION",
  "BAD_JSON",
  "UNAUTHENTICATED",
  "TOKEN_EXPIRED",
  "NOT_ALLOWED",
  "NOT_FOUND",
  "USERNAME_TAKEN",
  "ACCOUNT_BANNED",
  "STALE_REVISION",
  "ACTION_NOT_ALLOWED",
  "ITEM_EXISTS",
  "INSUFFICIENT_FUNDS",
  "INSUFFICIENT_ITEMS",
  "INVENTORY_FULL",
  "ALREADY_OWNED",
  "COOLDOWN_ACTIVE",
  "RATE_LIMITED",
  "INTERNAL",
  "UNAVAILABLE",
  "DISCORD_UNAVAILABLE",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  UNKNOWN_ACTION: 400,
  BAD_JSON: 400,
  UNAUTHENTICATED: 401,
  TOKEN_EXPIRED: 401,
  NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  USERNAME_TAKEN: 409,
  ACCOUNT_BANNED: 403,
  STALE_REVISION: 409,
  ACTION_NOT_ALLOWED: 409,
  ITEM_EXISTS: 409,
  INSUFFICIENT_FUNDS: 409,
  INSUFFICIENT_ITEMS: 409,
  INVENTORY_FULL: 409,
  ALREADY_OWNED: 409,
  COOLDOWN_ACTIVE: 429,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  UNAVAILABLE: 503,
  DISCORD_UNAVAILABLE: 503,
};

export const DEFAULT_ERROR_MESSAGE: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "The input is not valid.",
  UNKNOWN_ACTION: "The action type does not exist.",
  BAD_JSON: "The body is not valid JSON.",
  UNAUTHENTICATED: "Sign in first.",
  TOKEN_EXPIRED: "The access token has expired.",
  NOT_ALLOWED: "You may not do this.",
  NOT_FOUND: "Not found.",
  USERNAME_TAKEN: "That username is taken. Pick another one.",
  ACCOUNT_BANNED: "This account is banned.",
  STALE_REVISION: "Your state is out of date. Read it again.",
  ACTION_NOT_ALLOWED: "The rules do not allow this action now.",
  ITEM_EXISTS: "An item with that id already exists.",
  INSUFFICIENT_FUNDS: "You do not have enough money.",
  INSUFFICIENT_ITEMS: "You do not have enough of that item.",
  INVENTORY_FULL: "Your inventory is full.",
  ALREADY_OWNED: "You already own this equipment.",
  COOLDOWN_ACTIVE: "This action is on cooldown.",
  RATE_LIMITED: "Too many requests. Wait and try again.",
  INTERNAL: "Something went wrong.",
  UNAVAILABLE: "The database does not answer.",
  DISCORD_UNAVAILABLE: "The Discord bot is not connected.",
};

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);
}

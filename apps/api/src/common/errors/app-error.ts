import { DEFAULT_ERROR_MESSAGE, ERROR_STATUS, type ErrorCode } from "@tycoon/shared";

// One error type for the whole api. The filter turns it into the shape in docs/api.md §1.
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;
  // Set on RATE_LIMITED so the filter can send a Retry-After header.
  readonly retryAfterS?: number;

  constructor(
    code: ErrorCode,
    message?: string,
    details?: Record<string, unknown>,
    options?: { retryAfterS?: number },
  ) {
    super(message ?? DEFAULT_ERROR_MESSAGE[code]);
    this.name = "AppError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
    this.retryAfterS = options?.retryAfterS;
  }
}

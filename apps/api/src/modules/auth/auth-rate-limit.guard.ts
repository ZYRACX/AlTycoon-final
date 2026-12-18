import { type CanActivate, type ExecutionContext, Injectable, Optional } from "@nestjs/common";
import type { Request } from "express";
import { AUTH_RATE_PER_MIN } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { RateLimiter } from "../../common/rate-limit";
import { AuthThrottleService } from "../../common/auth-throttle.service";

// A cap on the auth routes, per address: AUTH_RATE_PER_MIN per minute.
// The production store is PostgreSQL, shared across API instances and restarts.
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  // Fallback for direct construction in unit tests. Nest injects the shared
  // PostgreSQL store in the app.
  private readonly limiter = new RateLimiter();

  constructor(@Optional() private readonly throttle?: AuthThrottleService) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const address = request.ip ?? request.socket.remoteAddress ?? "unknown";
    if (!this.throttle) {
      return this.check(this.limiter.hit(address, AUTH_RATE_PER_MIN, 60_000));
    }
    return this.throttle
      .hit(`auth:ip:${address}`, AUTH_RATE_PER_MIN, 60_000)
      .then((result) => this.check(result));
  }

  private check(result: { allowed: boolean; retryAfterS: number }): boolean {
    if (!result.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        "Too many requests. Wait and try again.",
        undefined,
        { retryAfterS: result.retryAfterS },
      );
    }
    return true;
  }
}

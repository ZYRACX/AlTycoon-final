import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AUTH_RATE_PER_MIN } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { RateLimiter } from "../../common/rate-limit";

// A cap on the auth routes, per address: AUTH_RATE_PER_MIN per minute.
// One shared counter for the whole process. See SECURITY_BUGS_REPORT.md H1.
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly limiter = new RateLimiter();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const address = request.ip ?? request.socket.remoteAddress ?? "unknown";
    const result = this.limiter.hit(address, AUTH_RATE_PER_MIN, 60_000);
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

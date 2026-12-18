import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthThrottleService } from "../../common/auth-throttle.service";
import { AuthController } from "./auth.controller";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthService } from "./auth.service";
import { CleanupService } from "./cleanup.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { TokenService } from "./token.service";

// POST /auth/guest, /auth/register, /auth/login, /auth/refresh, /auth/logout and
// GET /auth/me. Contract: docs/api.md §3.
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthThrottleService,
    TokenService,
    JwtAuthGuard,
    AuthRateLimitGuard,
    CleanupService,
  ],
  exports: [AuthService, TokenService, JwtAuthGuard],
})
export class AuthModule {}

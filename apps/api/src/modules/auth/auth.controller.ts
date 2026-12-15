import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import {
  API_PREFIX,
  type AuthResult,
  GuestSessionSchema,
  type GuestSessionInput,
  LoginSchema,
  type LoginInput,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_S,
  RegisterSchema,
  type RegisterInput,
  type UserView,
} from "@tycoon/shared";
import { readCookie } from "../../common/cookies";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthService } from "./auth.service";
import { CurrentUser } from "./current-user.decorator";
import { JwtAuthGuard } from "./jwt-auth.guard";
import type { AuthUser } from "./token.service";

// POST /auth/register, /auth/login, /auth/guest, /auth/refresh, /auth/logout and
// GET /auth/me. Contract: docs/api.md §3.
// Every route has a limit per address (SECURITY_BUGS_REPORT.md H1).
@Controller("auth")
@UseGuards(AuthRateLimitGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post("register")
  @HttpCode(201)
  async register(
    @Body(new ZodValidationPipe(RegisterSchema)) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    const result = await this.auth.register(body);
    this.setRefreshCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn };
  }

  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    const result = await this.auth.login(body);
    this.setRefreshCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn };
  }

  @Post("guest")
  @HttpCode(201)
  async guest(
    @Body(new ZodValidationPipe(GuestSessionSchema)) body: GuestSessionInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResult> {
    const result = await this.auth.guest(body);
    this.setRefreshCookie(res, result.refreshToken);
    return { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn };
  }

  @Post("refresh")
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const cookie = readCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    const result = await this.auth.refresh(cookie);
    this.setRefreshCookie(res, result.refreshToken);
    return { accessToken: result.accessToken, expiresIn: result.expiresIn };
  }

  @Post("logout")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readCookie(req.headers.cookie, REFRESH_COOKIE_NAME));
    res.clearCookie(REFRESH_COOKIE_NAME, { path: this.cookiePath() });
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthUser): Promise<{ user: UserView }> {
    return { user: await this.auth.me(user.userId) };
  }

  private cookiePath(): string {
    return `${API_PREFIX}/auth`;
  }

  private setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      // Secure outside local development, so the cookie never travels over a
      // plain connection by accident (SECURITY_BUGS_REPORT.md L3).
      secure: this.config.get<string>("NODE_ENV") !== "development",
      path: this.cookiePath(),
      maxAge: REFRESH_TOKEN_TTL_S * 1000,
    });
  }
}

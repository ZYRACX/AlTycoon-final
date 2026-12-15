import { timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppError } from "../../common/errors/app-error";

// The bot is a separate process. It proves it is the bot with a shared secret
// sent as `Authorization: Bearer <BOT_API_SECRET>`. The Discord bot token never
// goes to the API.
@Injectable()
export class BotAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>("BOT_API_SECRET")?.trim();
    if (!secret) {
      throw new AppError("UNAVAILABLE", "The bot API secret is not configured.");
    }

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const header = request.headers.authorization;
    const value = Array.isArray(header) ? header[0] : header;
    const parts = (value ?? "").split(" ");
    const token = parts.length === 2 && parts[0] === "Bearer" ? parts[1] : null;
    if (!token) throw new AppError("UNAUTHENTICATED", "The bot secret is missing.");

    const given = Buffer.from(token);
    const expected = Buffer.from(secret);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new AppError("UNAUTHENTICATED", "The bot secret is not valid.");
    }
    return true;
  }
}

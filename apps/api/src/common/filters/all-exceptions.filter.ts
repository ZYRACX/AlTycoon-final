import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";
import { DEFAULT_ERROR_MESSAGE } from "@tycoon/shared";
import { AppError } from "../errors/app-error";

// Turns every failure into { code, message, details? }. See docs/api.md §1 and §9.
// The real text of an unexpected error goes to the log, never to the client
// (SECURITY_BUGS_REPORT.md L2 and L4).
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof AppError) {
      if (exception.retryAfterS) {
        response.setHeader("Retry-After", String(exception.retryAfterS));
      }
      response.status(exception.status).json({
        code: exception.code,
        message: exception.message,
        ...(exception.details ? { details: exception.details } : {}),
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = status === 429 ? "RATE_LIMITED" : status >= 500 ? "INTERNAL" : "VALIDATION_FAILED";
      // The client gets a fixed text. The route and the real text go to the log.
      this.logger.warn(`HttpException ${status}: ${exception.message}`);
      response.status(status).json({ code, message: DEFAULT_ERROR_MESSAGE[code] });
      return;
    }

    const isProduction = process.env.NODE_ENV === "production";
    this.logger.error(
      isProduction
        ? `Unexpected error: ${exception instanceof Error ? exception.message : "unknown"}`
        : (exception instanceof Error ? (exception.stack ?? exception.message) : String(exception)),
    );
    response.status(500).json({ code: "INTERNAL", message: DEFAULT_ERROR_MESSAGE.INTERNAL });
  }
}

import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { API_PREFIX, DEV_WEB_ORIGIN, JSON_BODY_LIMIT } from "@tycoon/shared";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { apiSecurity } from "./common/security";

function parseTrustProxy(value: string | undefined): boolean | number | string {
  const raw = value?.trim();
  if (!raw || raw.toLowerCase() === "false") return false;
  if (raw.toLowerCase() === "true") return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const config = app.get(ConfigService);

  // Do not tell the world which server runs here (SECURITY_BUGS_REPORT.md M5).
  app.disable("x-powered-by");

  // Trust X-Forwarded-For only from the configured proxy list. The Nginx
  // container sets TRUST_PROXY to the Docker private range and overwrites the
  // header, so a direct client cannot spoof its address.
  const trustProxy = parseTrustProxy(config.get<string>("TRUST_PROXY"));
  if (trustProxy !== false) {
    app.set("trust proxy", trustProxy);
  }

  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ""));
  app.useBodyParser("json", { limit: JSON_BODY_LIMIT });

  const corsOrigin = config.get<string>("CORS_ORIGIN") ?? DEV_WEB_ORIGIN;
  const isProduction = config.get<string>("NODE_ENV") === "production";
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
  });
  for (const middleware of apiSecurity({ isProduction, allowedOrigins: [corsOrigin] })) {
    app.use(middleware);
  }

  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const port = config.get<number>("API_PORT") ?? 3000;
  const host = config.get<string>("API_HOST") ?? "127.0.0.1";
  await app.listen(port, host);

  Logger.log(`api on http://${host}:${port}${API_PREFIX}`, "Bootstrap");
}

void bootstrap();

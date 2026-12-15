import { Controller, Get } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../prisma/prisma.service";

// GET /api/v1/health. The only route without auth. See docs/api.md §2.
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: "ok"; db: "up" }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new AppError("UNAVAILABLE");
    }
    return { status: "ok", db: "up" };
  }
}

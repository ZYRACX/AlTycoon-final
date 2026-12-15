import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

// The only place that opens a database connection. See docs/backend-database.md §1.
// The client connects on the first query, so the api can boot without a database.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({ log: ["warn", "error"] });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log("database connection closed");
  }
}

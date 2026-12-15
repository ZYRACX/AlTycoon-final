import { Controller, Get, UseGuards } from "@nestjs/common";
import { AdminGuard } from "./admin.guard";
import { DashboardService } from "./dashboard.service";

@Controller("admin/dashboard")
@UseGuards(AdminGuard)
export class AdminDashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get("overview")
  async overview() {
    return this.dashboard.overview();
  }

  @Get("analytics")
  async analytics() {
    return this.dashboard.analytics();
  }
}

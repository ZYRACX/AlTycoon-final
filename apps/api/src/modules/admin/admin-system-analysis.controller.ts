import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { SystemAnalysisQuerySchema, type SystemAnalysisQueryInput } from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";
import { SystemAnalysisService } from "./system-analysis.service";

@Controller("admin/system-analysis")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminSystemAnalysisController {
  constructor(private readonly analysis: SystemAnalysisService) {}

  @Get("activity")
  async activity(@Query(new ZodValidationPipe(SystemAnalysisQuerySchema)) query: SystemAnalysisQueryInput) {
    return this.analysis.activity(query);
  }
}

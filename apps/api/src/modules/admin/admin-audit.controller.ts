import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuditLogQuerySchema, type AuditLogQueryInput } from "@tycoon/shared";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuditService } from "../game/audit.service";
import { AdminGuard } from "./admin.guard";
import { AdminRoleGuard } from "./admin-role.guard";

@Controller("admin/audit-logs")
@UseGuards(AdminGuard, AdminRoleGuard)
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  async list(@Query(new ZodValidationPipe(AuditLogQuerySchema)) query: AuditLogQueryInput) {
    return this.audit.list(query);
  }
}

import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AdminRole } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import { ADMIN_ROLES_KEY } from "./admin.decorators";
import type { AdminRequest } from "./admin.guard";

// Checks the role that AdminGuard put on the request against @Roles(...).
@Injectable()
export class AdminRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(ADMIN_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const request = context.switchToHttp().getRequest<AdminRequest>();
    const role = request.admin?.role;
    if (!role || !roles.includes(role)) {
      throw new AppError("NOT_ALLOWED", "Your admin role may not do this.");
    }
    return true;
  }
}

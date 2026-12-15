import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import type { AdminRole } from "@tycoon/shared";
import { AppError } from "../../common/errors/app-error";
import type { AdminActor } from "../game/game.types";
import type { AdminRequest } from "./admin.guard";

export const ADMIN_ROLES_KEY = "admin_roles";

// The roles that may call a route. No decorator means any admin role may call it.
export const Roles = (...roles: AdminRole[]) => SetMetadata(ADMIN_ROLES_KEY, roles);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AdminActor => {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    if (!request.admin) throw new AppError("NOT_ALLOWED");
    return request.admin;
  },
);

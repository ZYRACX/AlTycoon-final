import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthRequest } from "./jwt-auth.guard";
import type { AuthUser } from "./token.service";

// The user id comes from the token, never from the body. See skills/api-module.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    return request.user;
  },
);

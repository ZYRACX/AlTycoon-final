import type { AdminRole } from "@tycoon/shared";
import { useAdminMe } from "./useAdminMe";

// Role rules mirror the api guards. The api still checks every call.
export function useCanWrite(): boolean {
  const me = useAdminMe();
  const role: AdminRole | undefined = me.data?.admin.role;
  return role === "OWNER" || role === "ADMINISTRATOR";
}

export function useIsModeratorOrAbove(): boolean {
  const me = useAdminMe();
  const role: AdminRole | undefined = me.data?.admin.role;
  return role === "OWNER" || role === "ADMINISTRATOR" || role === "MODERATOR";
}

import { LogOut, ShieldCheck } from "lucide-react";
import type { UserView } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import {
  Badge,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useAdminMe } from "@/features/admin/hooks/useAdminMe";
import { titleCase } from "@/lib/format";

const PERMISSIONS: { role: string; rights: string }[] = [
  { role: "OWNER", rights: "Full system access, including every configuration and economy change." },
  { role: "ADMINISTRATOR", rights: "Manage players, items, inventory, economy, mining and equipment." },
  { role: "MODERATOR", rights: "Inspect players and restrict or unrestrict a player." },
  { role: "VIEWER", rights: "Read-only access to the dashboard and game data." },
];

export function ProfileSection({
  user,
  isSigningOut,
  onSignOut,
}: {
  user: UserView;
  isSigningOut: boolean;
  onSignOut: () => void;
}) {
  const me = useAdminMe();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Profile" description="Your administrative account and role." />

      <Panel title="Account">
        {me.isLoading ? <LoadingBlock rows={2} /> : null}
        {me.isError ? (
          <ErrorBlock message={adminErrorText(me.error)} onRetry={() => me.refetch()} />
        ) : null}
        <div className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Username</p>
            <p className="font-medium">{user.username ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Display name</p>
            <p>{user.displayName}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Account ID</p>
            <p className="font-mono text-xs">{user.id}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Admin role</p>
            <p>
              {me.data ? (
                <Badge tone="good">
                  <ShieldCheck className="mr-1 size-3" /> {titleCase(me.data.admin.role)}
                </Badge>
              ) : (
                "—"
              )}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Button type="button" variant="outline" size="sm" onClick={onSignOut} disabled={isSigningOut}>
            <LogOut /> {isSigningOut ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </Panel>

      <Panel title="Role permissions" description="The api checks every call, not only the dashboard.">
        <Table headers={["Role", "Permissions"]}>
          {PERMISSIONS.map((row) => (
            <tr key={row.role}>
              <td className="px-3 py-2 font-medium">{titleCase(row.role)}</td>
              <td className="px-3 py-2 text-muted-foreground">{row.rights}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}

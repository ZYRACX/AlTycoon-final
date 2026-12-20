import {
  Activity,
  BarChart3,
  Bot,
  Boxes,
  Coins,
  Compass,
  Factory,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Pickaxe,
  ScrollText,
  Settings,
  Store,
  UserCircle,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { UserView } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/admin/primitives";
import { useAdminMe } from "@/features/admin/hooks/useAdminMe";
import { cn } from "@/lib/utils";
import { AnalyticsSection } from "./sections/AnalyticsSection";
import { AuditLogsSection } from "./sections/AuditLogsSection";
import { DashboardSection } from "./sections/DashboardSection";
import { DiscordSection } from "./sections/DiscordSection";
import { EconomySection } from "./sections/EconomySection";
import { EquipmentSection } from "./sections/EquipmentSection";
import { ExplorationSection } from "./sections/ExplorationSection";
import { InventorySection } from "./sections/InventorySection";
import { ItemsSection } from "./sections/ItemsSection";
import { ManufacturingSection } from "./sections/ManufacturingSection";
import { MarketplaceSection } from "./sections/MarketplaceSection";
import { MiningSection } from "./sections/MiningSection";
import { PlayersSection } from "./sections/PlayersSection";
import { ProfileSection } from "./sections/ProfileSection";
import { SettingsSection } from "./sections/SettingsSection";
import { SystemAnalysisSection } from "./sections/SystemAnalysisSection";
import { titleCase } from "@/lib/format";

type AdminSection =
  | "dashboard"
  | "analytics"
  | "players"
  | "items"
  | "inventory"
  | "economy"
  | "mining"
  | "exploration"
  | "manufacturing"
  | "equipment"
  | "marketplace"
  | "discord"
  | "audit-logs"
  | "settings"
  | "analysis-mining"
  | "analysis-exploration"
  | "profile";

type NavItem = { id: AdminSection; label: string; icon: LucideIcon };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Players",
    items: [
      { id: "players", label: "Players", icon: Users },
      { id: "inventory", label: "Inventory", icon: Boxes },
    ],
  },
  {
    label: "Game content",
    items: [
      { id: "items", label: "Items", icon: Package },
      { id: "mining", label: "Mining", icon: Pickaxe },
      { id: "exploration", label: "Exploration", icon: Compass },
      { id: "manufacturing", label: "Manufacturing", icon: Factory },
      { id: "equipment", label: "Equipment", icon: Wrench },
    ],
  },
  {
    label: "Economy",
    items: [{ id: "economy", label: "Economy", icon: Coins }],
  },
  {
    label: "System Analysis",
    items: [
      { id: "analysis-mining", label: "Mining", icon: Pickaxe },
      { id: "analysis-exploration", label: "Exploration", icon: Compass },
    ],
  },
  {
    label: "Operations",
    items: [
      { id: "discord", label: "Discord", icon: Bot },
      { id: "audit-logs", label: "Activity logs", icon: ScrollText },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
  {
    label: "Coming soon",
    items: [{ id: "marketplace", label: "Marketplace", icon: Store }],
  },
];

const SECTION_LABEL: Record<AdminSection, string> = {
  dashboard: "Dashboard",
  analytics: "Analytics",
  players: "Players",
  items: "Items",
  inventory: "Inventory",
  economy: "Economy",
  mining: "Mining",
  exploration: "Exploration",
  manufacturing: "Manufacturing",
  equipment: "Equipment",
  marketplace: "Marketplace",
  discord: "Discord",
  "audit-logs": "Activity logs",
  settings: "Settings",
  "analysis-mining": "System Analysis · Mining",
  "analysis-exploration": "System Analysis · Exploration",
  profile: "Profile",
};

function sectionFromHash(): AdminSection {
  const raw = window.location.hash.replace(/^#\/admin\/?/, "").split("?")[0] ?? "";
  return Object.prototype.hasOwnProperty.call(SECTION_LABEL, raw)
    ? (raw as AdminSection)
    : "dashboard";
}

function inventoryPlayerFromHash(): string | null {
  return new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("player");
}

export function AdminPage({
  user,
  isSigningOut,
  onSignOut,
  onExitGame,
}: {
  user: UserView;
  isSigningOut: boolean;
  onSignOut: () => void;
  onExitGame: () => void;
}) {
  const [section, setSection] = useState<AdminSection>(() => sectionFromHash());
  const [inventoryPlayerId, setInventoryPlayerId] = useState<string | null>(() => inventoryPlayerFromHash());
  const [menuOpen, setMenuOpen] = useState(false);
  const me = useAdminMe();

  useEffect(() => {
    const onHash = () => {
      setSection(sectionFromHash());
      setInventoryPlayerId(inventoryPlayerFromHash());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function go(next: AdminSection) {
    setSection(next);
    setMenuOpen(false);
    window.location.hash = `#/admin/${next}`;
    window.scrollTo({ top: 0 });
  }

  function handleSignOut() {
    window.location.hash = "";
    onSignOut();
  }

  return (
    <div className="dark min-h-dvh bg-background text-foreground">
      {menuOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r bg-card/95 transition-transform lg:translate-x-0",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <Pickaxe className="size-4" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">AlTycoon Admin</p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Control panel</p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="ml-auto lg:hidden"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-5">
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => go(item.id)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                          active
                            ? "bg-emerald-500/10 font-medium text-emerald-300"
                            : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="min-w-0 flex-1 text-left">{item.label}</span>
                        {item.id === "marketplace" ? (
                          <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-amber-300">
                            Soon
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          <div className="mb-2">
            <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Account
            </p>
            <button
              type="button"
              onClick={() => go("profile")}
              aria-current={section === "profile" ? "page" : undefined}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                section === "profile"
                  ? "bg-emerald-500/10 font-medium text-emerald-300"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <UserCircle className="size-4 shrink-0" />
              Profile
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
            >
              <LogOut className="size-4 shrink-0" />
              {isSigningOut ? "Signing out..." : "Logout"}
            </button>
          </div>
        </nav>

        <div className="border-t px-3 py-3">
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={onExitGame}>
            <Activity /> Back to the game page
          </Button>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-6">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="lg:hidden"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu />
          </Button>
          <span className="text-sm font-medium">{SECTION_LABEL[section]}</span>
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hidden sm:inline">{user.displayName}</span>
            {me.data ? <Badge tone="good">{titleCase(me.data.admin.role)}</Badge> : null}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          {section === "dashboard" ? <DashboardSection /> : null}
          {section === "analytics" ? <AnalyticsSection /> : null}
          {section === "players" ? <PlayersSection /> : null}
          {section === "items" ? <ItemsSection /> : null}
          {section === "inventory" ? (
            <InventorySection
              playerId={inventoryPlayerId}
              onViewPlayer={(playerId) => {
                window.location.hash = `#/admin/inventory?player=${encodeURIComponent(playerId)}`;
                setInventoryPlayerId(playerId);
                window.scrollTo({ top: 0 });
              }}
              onBackToInventory={() => {
                window.location.hash = "#/admin/inventory";
                setInventoryPlayerId(null);
                window.scrollTo({ top: 0 });
              }}
            />
          ) : null}
          {section === "economy" ? <EconomySection /> : null}
          {section === "mining" ? <MiningSection /> : null}
          {section === "exploration" ? <ExplorationSection /> : null}
          {section === "manufacturing" ? <ManufacturingSection /> : null}
          {section === "equipment" ? <EquipmentSection /> : null}
          {section === "marketplace" ? <MarketplaceSection /> : null}
          {section === "discord" ? <DiscordSection /> : null}
          {section === "audit-logs" ? <AuditLogsSection /> : null}
          {section === "settings" ? <SettingsSection /> : null}
          {section === "analysis-mining" ? <SystemAnalysisSection action="MINING" /> : null}
          {section === "analysis-exploration" ? <SystemAnalysisSection action="EXPLORATION" /> : null}
          {section === "profile" ? (
            <ProfileSection user={user} isSigningOut={isSigningOut} onSignOut={handleSignOut} />
          ) : null}
        </main>
      </div>
    </div>
  );
}

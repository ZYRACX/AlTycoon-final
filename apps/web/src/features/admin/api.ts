import type {
  AdminActorView,
  AdminSearchInput,
  AdminUserDetail,
  AdminUserSummary,
  AnalyticsResponse,
  AuditLogQueryInput,
  AuditLogView,
  BalanceAdjustmentInput,
  DashboardOverview,
  DiscordCommandView,
  DiscordEmojiView,
  DiscordStatusView,
  EconomyConfigUpdateInput,
  EconomyOverview,
  EconomyStatistics,
  EquipmentCreateInput,
  ExplorationConfigUpdateInput,
  ExplorationConfigView,
  EquipmentUpdateInput,
  EquipmentView,
  GameSettingsView,
  InventoryAdminRow,
  InventoryHistoryQueryInput,
  InventoryListQueryInput,
  ItemCreateInput,
  ItemListQueryInput,
  ItemUpdateInput,
  ItemView,
  ManufacturingConfigUpdateInput,
  ManufacturingConfigView,
  MiningConfigUpdateInput,
  MiningConfigView,
  MiningStatistics,
  Paginated,
  PlayerDetail,
  PlayerActivityQuery,
  PlayerActivityView,
  PlayerItemChangeInput,
  PlayerListQueryInput,
  PlayerSummary,
  PlayerUpdateInput,
  SettingsUpdateInput,
  SystemAnalysisQueryInput,
  SystemAnalysisView,
  TransactionListQueryInput,
  TransactionView,
} from "@tycoon/shared";
import { apiFetch } from "@/lib/api";

// The admin panel. Every call needs an admin token. Contract: docs/api.md §12.

export function searchUsers(input: AdminSearchInput): Promise<{ users: AdminUserSummary[] }> {
  return apiFetch<{ users: AdminUserSummary[] }>("/admin/users", {
    query: { query: input.query, limit: input.limit },
  });
}

export function fetchUserDetail(userId: string): Promise<AdminUserDetail> {
  return apiFetch<AdminUserDetail>(`/admin/users/${userId}`);
}

export function banUser(userId: string, reason?: string): Promise<AdminUserDetail> {
  return apiFetch<AdminUserDetail>(`/admin/users/${userId}/ban`, {
    method: "POST",
    body: { reason: reason?.trim() || undefined },
  });
}

export function unbanUser(userId: string): Promise<AdminUserDetail> {
  return apiFetch<AdminUserDetail>(`/admin/users/${userId}/unban`, {
    method: "POST",
    body: {},
  });
}

// Keeps query strings compact: undefined, null and empty strings are left out.
function toQuery(input: object): Record<string, string | number | boolean | undefined> {
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

export function fetchAdminMe(): Promise<{ admin: AdminActorView }> {
  return apiFetch<{ admin: AdminActorView }>("/admin/account/me");
}

// Dashboard
export function fetchDashboardOverview(): Promise<DashboardOverview> {
  return apiFetch<DashboardOverview>("/admin/dashboard/overview");
}

export function fetchAnalytics(): Promise<AnalyticsResponse> {
  return apiFetch<AnalyticsResponse>("/admin/dashboard/analytics");
}

// Players
export function fetchPlayers(query: PlayerListQueryInput): Promise<Paginated<PlayerSummary>> {
  return apiFetch<Paginated<PlayerSummary>>("/admin/players", {
    query: toQuery(query),
  });
}

export function fetchPlayerDetail(playerId: string): Promise<PlayerDetail> {
  return apiFetch<PlayerDetail>(`/admin/players/${playerId}`);
}

export function fetchPlayerActivity(playerId: string, query: PlayerActivityQuery): Promise<Paginated<PlayerActivityView>> {
  return apiFetch<Paginated<PlayerActivityView>>(`/admin/players/${playerId}/activity`, { query: toQuery(query) });
}

export function updatePlayer(playerId: string, input: PlayerUpdateInput): Promise<PlayerDetail> {
  return apiFetch<PlayerDetail>(`/admin/players/${playerId}`, { method: "PATCH", body: input });
}

export function adjustPlayerBalance(
  playerId: string,
  input: BalanceAdjustmentInput,
): Promise<{ playerId: string; balanceAfter: number; amount: number }> {
  return apiFetch(`/admin/players/${playerId}/balance-adjustments`, {
    method: "POST",
    body: input,
  });
}

export function changePlayerItems(
  playerId: string,
  input: PlayerItemChangeInput,
): Promise<{ playerId: string; itemId: string; quantity: number; balance: number }> {
  return apiFetch(`/admin/players/${playerId}/items`, { method: "POST", body: input });
}

// Items
export function fetchItems(query: ItemListQueryInput): Promise<Paginated<ItemView>> {
  return apiFetch<Paginated<ItemView>>("/admin/items", { query: toQuery(query) });
}

export function createItem(input: ItemCreateInput): Promise<ItemView> {
  return apiFetch<ItemView>("/admin/items", { method: "POST", body: input });
}

export function updateItem(itemId: string, input: ItemUpdateInput): Promise<ItemView> {
  return apiFetch<ItemView>(`/admin/items/${itemId}`, { method: "PATCH", body: input });
}

export function disableItem(itemId: string): Promise<ItemView> {
  return apiFetch<ItemView>(`/admin/items/${itemId}`, { method: "DELETE" });
}

// Inventory
export function fetchInventory(query: InventoryListQueryInput): Promise<Paginated<InventoryAdminRow>> {
  return apiFetch<Paginated<InventoryAdminRow>>("/admin/inventory", { query: toQuery(query) });
}

export function fetchInventoryHistory(
  query: InventoryHistoryQueryInput,
): Promise<Paginated<AuditLogView>> {
  return apiFetch<Paginated<AuditLogView>>("/admin/inventory/history", { query: toQuery(query) });
}

// Economy
export function fetchEconomyOverview(): Promise<EconomyOverview> {
  return apiFetch<EconomyOverview>("/admin/economy/overview");
}

export function fetchEconomyTransactions(
  query: TransactionListQueryInput,
): Promise<Paginated<TransactionView>> {
  return apiFetch<Paginated<TransactionView>>("/admin/economy/transactions", {
    query: toQuery(query),
  });
}

export function fetchEconomyStatistics(): Promise<EconomyStatistics> {
  return apiFetch<EconomyStatistics>("/admin/economy/statistics");
}

export function fetchEconomyConfig(): Promise<GameSettingsView> {
  return apiFetch<GameSettingsView>("/admin/economy/config");
}

export function updateEconomyConfig(
  input: EconomyConfigUpdateInput,
): Promise<GameSettingsView> {
  return apiFetch<GameSettingsView>("/admin/economy/config", { method: "PATCH", body: input });
}

// Mining
export function fetchMiningConfig(): Promise<MiningConfigView> {
  return apiFetch<MiningConfigView>("/admin/mining/config");
}

export function updateMiningConfig(input: MiningConfigUpdateInput): Promise<MiningConfigView> {
  return apiFetch<MiningConfigView>("/admin/mining/config", { method: "PATCH", body: input });
}

export function fetchMiningStatistics(): Promise<MiningStatistics> {
  return apiFetch<MiningStatistics>("/admin/mining/statistics");
}

// Exploration
export function fetchExplorationConfig(): Promise<ExplorationConfigView> {
  return apiFetch<ExplorationConfigView>("/admin/exploration/config");
}

export function updateExplorationConfig(
  input: ExplorationConfigUpdateInput,
): Promise<ExplorationConfigView> {
  return apiFetch<ExplorationConfigView>("/admin/exploration/config", {
    method: "PATCH",
    body: input,
  });
}

// Manufacturing
export function fetchManufacturingConfig(): Promise<ManufacturingConfigView> {
  return apiFetch<ManufacturingConfigView>("/admin/manufacturing/config");
}

export function updateManufacturingConfig(
  input: ManufacturingConfigUpdateInput,
): Promise<ManufacturingConfigView> {
  return apiFetch<ManufacturingConfigView>("/admin/manufacturing/config", {
    method: "PATCH",
    body: input,
  });
}

// Equipment
export function fetchEquipment(): Promise<{ equipment: EquipmentView[] }> {
  return apiFetch<{ equipment: EquipmentView[] }>("/admin/equipment");
}

export function createEquipment(input: EquipmentCreateInput): Promise<EquipmentView> {
  return apiFetch<EquipmentView>("/admin/equipment", { method: "POST", body: input });
}

export function updateEquipment(
  equipmentId: string,
  input: EquipmentUpdateInput,
): Promise<EquipmentView> {
  return apiFetch<EquipmentView>(`/admin/equipment/${equipmentId}`, {
    method: "PATCH",
    body: input,
  });
}

export function disableEquipment(equipmentId: string): Promise<EquipmentView> {
  return apiFetch<EquipmentView>(`/admin/equipment/${equipmentId}`, { method: "DELETE" });
}

// Discord
export function fetchDiscordStatus(): Promise<DiscordStatusView> {
  return apiFetch<DiscordStatusView>("/admin/discord/status");
}

export function fetchDiscordCommands(): Promise<{ commands: DiscordCommandView[] }> {
  return apiFetch<{ commands: DiscordCommandView[] }>("/admin/discord/commands");
}

export function fetchDiscordEmojis(): Promise<{ configured: boolean; emojis: DiscordEmojiView[] }> {
  return apiFetch<{ configured: boolean; emojis: DiscordEmojiView[] }>("/admin/discord/emojis");
}

export function refreshDiscordEmojis(): Promise<{ configured: boolean; emojis: DiscordEmojiView[] }> {
  return apiFetch<{ configured: boolean; emojis: DiscordEmojiView[] }>(
    "/admin/discord/emojis/refresh",
    { method: "POST", body: {} },
  );
}

// System analysis
export function fetchSystemAnalysis(query: SystemAnalysisQueryInput): Promise<SystemAnalysisView> {
  return apiFetch<SystemAnalysisView>("/admin/system-analysis/activity", { query: toQuery(query) });
}

// Audit logs
export function fetchAuditLogs(query: AuditLogQueryInput): Promise<Paginated<AuditLogView>> {
  return apiFetch<Paginated<AuditLogView>>("/admin/audit-logs", { query: toQuery(query) });
}

// Settings
export function fetchSettings(): Promise<GameSettingsView> {
  return apiFetch<GameSettingsView>("/admin/settings");
}

export function updateSettings(input: SettingsUpdateInput): Promise<GameSettingsView> {
  return apiFetch<GameSettingsView>("/admin/settings", { method: "PATCH", body: input });
}

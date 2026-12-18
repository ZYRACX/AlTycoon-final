import {
  REQUEST_TIMEOUT_MS,
  type BotEquipmentInput,
  type BotLeaderboardResult,
  type BotManufacturingStartInput,
  type BotPlayerStartInput,
  type BotSellInput,
  type BotShopView,
  type BotStartResult,
  type BotStatusAck,
  type BotStatusReport,
  type EquipmentPurchaseResult,
  type EquipmentView,
  type ExplorationResult,
  type InventoryView,
  type InventoryUpgradeResult,
  type LeaderboardQueryInput,
  type ManufacturingCollectResult,
  type ManufacturingStatusView,
  type MiningResult,
  type PlayerProfile,
  type SellResultView,
} from "@tycoon/shared";

export type BotHealth = { status: "ok"; db: "up" };

export class BotApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "BotApiError";
  }
}

type RequestOptions = {
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | number | undefined>;
};

// All game actions go through the API. The bot never opens the database.
export class BotApiClient {
  constructor(
    private readonly apiUrl: string,
    private readonly secret: string,
  ) {}

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(`${this.apiUrl}/api/v1${path}`);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.secret}`,
        },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new BotApiError(
        "API_UNREACHABLE",
        `Could not reach the AlTycoon API at ${this.apiUrl}.`,
        0,
      );
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        code?: unknown;
        message?: unknown;
      } | null;
      const code = typeof body?.code === "string" ? body.code : "INTERNAL";
      const message =
        typeof body?.message === "string" ? body.message : "The API answered with an error.";
      throw new BotApiError(code, message, response.status);
    }

    return (await response.json()) as T;
  }

  // GET /health is the only route without auth. It checks the database with SELECT 1.
  health(): Promise<BotHealth> {
    return this.request<BotHealth>("/health");
  }

  startPlayer(input: BotPlayerStartInput): Promise<BotStartResult> {
    return this.request<BotStartResult>("/bot/players/start", { method: "POST", body: input });
  }

  getProfile(discordId: string): Promise<PlayerProfile> {
    return this.request<PlayerProfile>(`/bot/players/${encodeURIComponent(discordId)}`);
  }

  mine(discordId: string): Promise<MiningResult> {
    return this.request<MiningResult>(
      `/bot/players/${encodeURIComponent(discordId)}/mine`,
      { method: "POST" },
    );
  }

  explore(discordId: string): Promise<ExplorationResult> {
    return this.request<ExplorationResult>(
      `/bot/players/${encodeURIComponent(discordId)}/explore`,
      { method: "POST" },
    );
  }

  getManufacturing(discordId: string): Promise<ManufacturingStatusView> {
    return this.request<ManufacturingStatusView>(
      `/bot/players/${encodeURIComponent(discordId)}/manufacturing`,
    );
  }

  startManufacturing(
    discordId: string,
    input: BotManufacturingStartInput,
  ): Promise<ManufacturingStatusView> {
    return this.request<ManufacturingStatusView>(
      `/bot/players/${encodeURIComponent(discordId)}/manufacturing/start`,
      { method: "POST", body: input },
    );
  }

  collectManufacturing(discordId: string): Promise<ManufacturingCollectResult> {
    return this.request<ManufacturingCollectResult>(
      `/bot/players/${encodeURIComponent(discordId)}/manufacturing/collect`,
      { method: "POST" },
    );
  }

  getInventory(discordId: string): Promise<InventoryView> {
    return this.request<InventoryView>(
      `/bot/players/${encodeURIComponent(discordId)}/inventory`,
    );
  }

  upgradeInventory(discordId: string): Promise<InventoryUpgradeResult> {
    return this.request<InventoryUpgradeResult>(`/bot/players/${encodeURIComponent(discordId)}/inventory/upgrade`, { method: "POST" });
  }

  sell(discordId: string, input: BotSellInput): Promise<SellResultView> {
    return this.request<SellResultView>(
      `/bot/players/${encodeURIComponent(discordId)}/sell`,
      { method: "POST", body: input },
    );
  }

  getShop(): Promise<BotShopView> {
    return this.request<BotShopView>("/bot/shop");
  }

  buyEquipment(
    discordId: string,
    input: BotEquipmentInput,
  ): Promise<EquipmentPurchaseResult> {
    return this.request(`/bot/players/${encodeURIComponent(discordId)}/shop/buy`, {
      method: "POST",
      body: input,
    });
  }

  equipEquipment(discordId: string, input: BotEquipmentInput): Promise<EquipmentView> {
    return this.request<EquipmentView>(
      `/bot/players/${encodeURIComponent(discordId)}/equipment/equip`,
      { method: "POST", body: input },
    );
  }

  leaderboard(query: LeaderboardQueryInput): Promise<BotLeaderboardResult> {
    return this.request<BotLeaderboardResult>("/bot/leaderboard", {
      query: { sortBy: query.sortBy, limit: query.limit },
    });
  }

  reportStatus(report: BotStatusReport): Promise<BotStatusAck> {
    return this.request<BotStatusAck>("/bot/status", { method: "POST", body: report });
  }
}

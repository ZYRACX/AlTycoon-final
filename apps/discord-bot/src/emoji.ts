import {
  DISCORD_EMOJI_CACHE_TTL_MS,
  FALLBACK_EMOJIS,
  REQUEST_TIMEOUT_MS,
  type DiscordEmojiRecord,
} from "@tycoon/shared";

type EmojiApiResponse = {
  items?: { id?: unknown; name?: unknown; animated?: unknown }[];
};

// Fetches the bot application's own emojis. Item and equipment ids map to emoji
// names; a missing emoji falls back to a plain Unicode emoji.
export class EmojiCache {
  private cache: { at: number; emojis: DiscordEmojiRecord[] } | null = null;
  private applicationId: string | null;
  private lastRefreshAt: string | null = null;

  constructor(
    private readonly token: string,
    applicationId: string | null,
  ) {
    this.applicationId = applicationId;
  }

  setApplicationId(id: string | null): void {
    if (id && id !== this.applicationId) {
      this.applicationId = id;
      this.cache = null;
    }
  }

  getApplicationId(): string | null {
    return this.applicationId;
  }

  getLastRefreshAt(): string | null {
    return this.lastRefreshAt;
  }

  records(): DiscordEmojiRecord[] {
    return this.cache?.emojis ?? [];
  }

  async fetch(force = false): Promise<DiscordEmojiRecord[]> {
    if (!this.applicationId) return [];
    if (!force && this.cache && Date.now() - this.cache.at < DISCORD_EMOJI_CACHE_TTL_MS) {
      return this.cache.emojis;
    }

    const response = await fetch(
      `https://discord.com/api/v10/applications/${this.applicationId}/emojis`,
      {
        headers: { Authorization: `Bot ${this.token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(`Discord answered ${response.status} for application emojis.`);
    }
    const body = (await response.json().catch(() => null)) as EmojiApiResponse | null;
    const items = Array.isArray(body?.items) ? body.items : [];
    const emojis: DiscordEmojiRecord[] = items
      .filter(
        (item): item is { id: string; name: string; animated?: boolean } =>
          typeof item.id === "string" && typeof item.name === "string",
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        animated: item.animated === true,
      }));

    this.cache = { at: Date.now(), emojis };
    this.lastRefreshAt = new Date().toISOString();
    return emojis;
  }

  format(name: string): string {
    const emoji = this.records().find((row) => row.name === name);
    if (emoji) return `<${emoji.animated ? "a" : ""}:${emoji.name}:${emoji.id}>`;
    return FALLBACK_EMOJIS[name] ?? "•";
  }
}

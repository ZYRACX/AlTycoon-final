import { Injectable } from "@nestjs/common";
import {
  DISCORD_ERROR_LIMIT,
  DISCORD_STATUS_STALE_MS,
  EQUIPMENT_EMOJIS,
  FALLBACK_EMOJIS,
  ITEM_EMOJIS,
  type BotErrorRecord,
  type BotStatusAck,
  type BotStatusReportInput,
  type DiscordEmojiRecord,
  type DiscordEmojiView,
  type DiscordStatusView,
} from "@tycoon/shared";

type BotState = {
  reported: boolean;
  connected: boolean;
  lastReportAt: number | null;
  botUsername: string | null;
  applicationId: string | null;
  commandsRegistered: number;
  lastConnectedAt: string | null;
  lastEmojiRefreshAt: string | null;
  emojis: DiscordEmojiRecord[];
  recentErrors: BotErrorRecord[];
};

// The bot pushes its status here. The API keeps it in memory, so the admin
// Discord page works without the Discord bot code or token inside the API.
@Injectable()
export class BotStatusService {
  private state: BotState = {
    reported: false,
    connected: false,
    lastReportAt: null,
    botUsername: null,
    applicationId: null,
    commandsRegistered: 0,
    lastConnectedAt: null,
    lastEmojiRefreshAt: null,
    emojis: [],
    recentErrors: [],
  };
  private refreshRequested = false;

  update(input: BotStatusReportInput): BotStatusAck {
    this.state = {
      reported: true,
      connected: input.connected,
      lastReportAt: Date.now(),
      botUsername: input.botUsername,
      applicationId: input.applicationId,
      commandsRegistered: input.commandsRegistered,
      lastConnectedAt: input.lastConnectedAt,
      lastEmojiRefreshAt: input.lastEmojiRefreshAt,
      emojis: input.emojis,
      recentErrors: input.recentErrors.slice(0, DISCORD_ERROR_LIMIT),
    };
    const refreshEmojis = this.refreshRequested;
    this.refreshRequested = false;
    return { refreshEmojis };
  }

  isConnected(): boolean {
    if (!this.state.reported || !this.state.connected || this.state.lastReportAt === null) {
      return false;
    }
    return Date.now() - this.state.lastReportAt <= DISCORD_STATUS_STALE_MS;
  }

  requestEmojiRefresh(): void {
    this.refreshRequested = true;
  }

  statusView(): DiscordStatusView {
    const emojis = this.emojiViews();
    return {
      tokenConfigured: this.state.reported,
      connected: this.isConnected(),
      botUsername: this.state.botUsername,
      applicationId: this.state.applicationId,
      commandsRegistered: this.state.commandsRegistered,
      emojiCount: emojis.filter((view) => view.available).length,
      missingEmojis: this.missingNames(),
      lastConnectedAt: this.state.lastConnectedAt,
      lastEmojiRefreshAt: this.state.lastEmojiRefreshAt,
      recentErrors: [...this.state.recentErrors],
    };
  }

  emojiView(): { configured: boolean; emojis: DiscordEmojiView[] } {
    return { configured: this.state.reported, emojis: this.emojiViews() };
  }

  private byName(): Map<string, DiscordEmojiRecord> {
    const map = new Map<string, DiscordEmojiRecord>();
    for (const emoji of this.state.emojis) map.set(emoji.name, emoji);
    return map;
  }

  private emojiViews(): DiscordEmojiView[] {
    const byName = this.byName();
    const mappings: [string, string][] = [
      ...Object.entries(ITEM_EMOJIS),
      ...Object.entries(EQUIPMENT_EMOJIS),
    ];
    const rows: DiscordEmojiView[] = mappings.map(([itemId, emojiName]) => {
      const emoji = byName.get(emojiName);
      return {
        emojiName,
        emojiId: emoji?.id ?? null,
        animated: emoji?.animated ?? false,
        available: Boolean(emoji),
        mappedItem: itemId,
        fallback: FALLBACK_EMOJIS[emojiName] ?? "•",
      };
    });

    const mappedNames = new Set(mappings.map(([, emojiName]) => emojiName));
    for (const emoji of this.state.emojis) {
      if (mappedNames.has(emoji.name)) continue;
      rows.push({
        emojiName: emoji.name,
        emojiId: emoji.id,
        animated: emoji.animated,
        available: true,
        mappedItem: null,
        fallback: "•",
      });
    }
    return rows;
  }

  private missingNames(): string[] {
    const byName = this.byName();
    const names = new Set([
      ...Object.values(ITEM_EMOJIS),
      ...Object.values(EQUIPMENT_EMOJIS),
    ]);
    return [...names].filter((name) => !byName.has(name));
  }
}

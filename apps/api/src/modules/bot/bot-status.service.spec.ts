import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { DISCORD_STATUS_STALE_MS } from "@tycoon/shared";
import { BotStatusService } from "./bot-status.service";

const REPORT = {
  connected: true,
  botUsername: "AlTycoon#0001",
  applicationId: "123456789012345678",
  commandsRegistered: 7,
  lastConnectedAt: "2026-12-15T00:00:00.000Z",
  lastEmojiRefreshAt: "2026-12-15T00:00:01.000Z",
  emojis: [{ id: "999", name: "stone", animated: false }],
  recentErrors: [],
};

describe("BotStatusService", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("starts disconnected until the bot reports", () => {
    const status = new BotStatusService();
    expect(status.isConnected()).toBe(false);
    const view = status.statusView();
    expect(view.tokenConfigured).toBe(false);
    expect(view.connected).toBe(false);
    expect(view.missingEmojis).toContain("stone");
    expect(status.emojiView().configured).toBe(false);
  });

  it("maps reported emojis and reports missing ones", () => {
    const status = new BotStatusService();
    expect(status.update(REPORT)).toEqual({ refreshEmojis: false });

    const view = status.statusView();
    expect(status.isConnected()).toBe(true);
    expect(view).toMatchObject({
      tokenConfigured: true,
      connected: true,
      botUsername: "AlTycoon#0001",
      applicationId: "123456789012345678",
      commandsRegistered: 7,
      emojiCount: 1,
      lastConnectedAt: REPORT.lastConnectedAt,
      lastEmojiRefreshAt: REPORT.lastEmojiRefreshAt,
    });
    expect(view.missingEmojis).not.toContain("stone");
    expect(view.missingEmojis).toContain("coal");

    const emojis = status.emojiView();
    expect(emojis.configured).toBe(true);
    expect(emojis.emojis.find((row) => row.emojiName === "stone")).toMatchObject({
      emojiId: "999",
      available: true,
      mappedItem: "stone",
    });
    expect(emojis.emojis.find((row) => row.emojiName === "coal")).toMatchObject({
      emojiId: null,
      available: false,
      mappedItem: "coal",
    });
  });

  it("marks a silent bot as disconnected", () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const status = new BotStatusService();
    status.update(REPORT);
    expect(status.isConnected()).toBe(true);

    now += DISCORD_STATUS_STALE_MS + 1;
    expect(status.isConnected()).toBe(false);
    expect(status.statusView().connected).toBe(false);
  });

  it("hands a refresh request to the bot once", () => {
    const status = new BotStatusService();
    status.requestEmojiRefresh();
    expect(status.update(REPORT)).toEqual({ refreshEmojis: true });
    expect(status.update(REPORT)).toEqual({ refreshEmojis: false });
  });
});

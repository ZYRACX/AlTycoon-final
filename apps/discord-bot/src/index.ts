import {
  ActionRowBuilder,
  type ChatInputCommandInteraction,
  Client,
  Events,
  GatewayIntentBits,
  type Interaction,
  type InteractionReplyOptions,
  type Message,
  MessageFlags,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from "discord.js";
import {
  DISCORD_ERROR_LIMIT,
  DISCORD_SELL_AUTOCOMPLETE_LIMIT,
  DISCORD_STATUS_HEARTBEAT_MS,
  LEADERBOARD_SIZE,
  type BotErrorRecord,
  type BotStatusAck,
  type EquipmentView,
  type LeaderboardQueryInput,
  type ManufacturingRecipeView,
  type PlayerProfile,
} from "@tycoon/shared";
import { BotApiClient, BotApiError } from "./api-client";
import { COMMAND_DEFINITIONS, findMessageCommand, MESSAGE_COMMAND_PREFIX } from "./commands";
import { loadConfig, type BotConfig } from "./env";
import { EmojiCache } from "./emoji";

type InteractionError = Error & { code?: number | string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  let config: BotConfig;
  try {
    config = loadConfig();
  } catch (error) {
    console.error(`[bot] ${errorMessage(error)}`);
    process.exitCode = 1;
    return;
  }

  const api = new BotApiClient(config.apiUrl, config.apiSecret);
  const emoji = new EmojiCache(config.token, config.applicationId);
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  });

  let connected = false;
  let commandsRegistered = 0;
  let lastConnectedAt: string | null = null;
  const startedAt = Date.now();
  const recentErrors: BotErrorRecord[] = [];

  function recordError(context: string, error: unknown): void {
    const message = errorMessage(error).slice(0, 500);
    recentErrors.unshift({ at: new Date().toISOString(), context, message });
    if (recentErrors.length > DISCORD_ERROR_LIMIT) {
      recentErrors.length = DISCORD_ERROR_LIMIT;
    }
    console.warn(`[bot] ${context}: ${message}`);
  }

  async function reportStatus(): Promise<BotStatusAck | null> {
    try {
      return await api.reportStatus({
        connected,
        botUsername: client.user?.tag ?? null,
        applicationId: emoji.getApplicationId() ?? config.applicationId ?? null,
        commandsRegistered,
        lastConnectedAt,
        lastEmojiRefreshAt: emoji.getLastRefreshAt(),
        emojis: emoji.records(),
        recentErrors: [...recentErrors],
      });
    } catch (error) {
      console.warn(`[bot] status report failed: ${errorMessage(error)}`);
      return null;
    }
  }

  async function refreshEmojisAndReport(force = false): Promise<void> {
    try {
      await emoji.fetch(force);
    } catch (error) {
      recordError("emojis", error);
    }
    await reportStatus();
  }

  function discordIdentity(interaction: Interaction) {
    const user = interaction.user;
    return {
      discordId: user.id,
      username: user.username ?? null,
      displayName: user.globalName ?? user.username ?? null,
    };
  }

  function profileEmbed(profile: PlayerProfile) {
    const pickaxe = profile.currentEquipment
      ? `${emoji.format(profile.currentEquipment.id)} **${profile.currentEquipment.name}** (${profile.currentEquipment.miningMultiplier}x)`
      : "None";
    return {
      title: profile.displayName || profile.username || "Miner profile",
      color: 0x2dd4bf,
      fields: [
        { name: "Money", value: `$${profile.money}`, inline: true },
        { name: "Level", value: `${profile.level}`, inline: true },
        { name: "XP", value: `${profile.xp}/${profile.xpToNext}`, inline: true },
        { name: "Pickaxe", value: pickaxe, inline: true },
        { name: "Mined", value: `${profile.stats.totalMined}`, inline: true },
        { name: "Items collected", value: `${profile.stats.totalItemsCollected}`, inline: true },
      ],
    };
  }

  function findRecipe(
    recipes: ManufacturingRecipeView[],
    query: string,
  ): ManufacturingRecipeView | undefined {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return undefined;
    const active = recipes.filter((recipe) => recipe.isActive);
    return (
      active.find((recipe) => recipe.id.toLowerCase() === wanted) ??
      active.find(
        (recipe) =>
          recipe.outputItemId.toLowerCase() === wanted ||
          recipe.outputItemName.toLowerCase() === wanted ||
          recipe.inputItemId.toLowerCase() === wanted ||
          recipe.inputItemName.toLowerCase() === wanted,
      ) ??
      active.find(
        (recipe) =>
          recipe.id.toLowerCase().includes(wanted) ||
          recipe.outputItemName.toLowerCase().includes(wanted) ||
          recipe.inputItemName.toLowerCase().includes(wanted),
      )
    );
  }

  function recipeListText(recipes: ManufacturingRecipeView[]): string {
    const active = recipes.filter((recipe) => recipe.isActive);
    if (active.length === 0) return "No manufacturing recipes are available right now.";
    const lines = active
      .map((recipe) => {
        const byproduct =
          recipe.byproductItemId && recipe.byproductChancePercent > 0
            ? ` · ${recipe.byproductChancePercent}% chance of ${recipe.byproductQuantity}x ${recipe.byproductItemName ?? recipe.byproductItemId}`
            : "";
        return `\`${recipe.id}\` — ${recipe.inputQuantity}x ${recipe.inputItemName} → ${recipe.outputQuantity}x ${recipe.outputItemName} · ${recipe.durationSeconds}s per batch${byproduct}`;
      })
      .join("\n");
    return `${lines}\n\nUse \`/manufacture recipe:<id> quantity:<n>\` or \`!manufacture <id> [quantity]\`.`;
  }

  function shopEmbed(items: EquipmentView[]) {
    const lines = items
      .map(
        (item) =>
          `**${item.name}** — $${item.price} · ${item.miningMultiplier}x · level ${item.requiredLevel}+`,
      )
      .join("\n");
    return {
      title: "Pickaxe shop",
      description: `${lines}\n\nChoose a pickaxe below to buy or equip it.`,
      color: 0x2dd4bf,
    };
  }

  async function sendSafe(
    interaction: Interaction,
    content: string,
    ephemeral: boolean,
  ): Promise<void> {
    if (!interaction.isRepliable()) return;
    try {
      const payload: InteractionReplyOptions = {
        content,
        ...(ephemeral ? { flags: MessageFlags.Ephemeral } : {}),
      };
      if (interaction.deferred && !interaction.replied) {
        await interaction.editReply({ content });
      } else if (interaction.replied) {
        await interaction.followUp(payload);
      } else {
        await interaction.reply(payload);
      }
    } catch (error) {
      const code = (error as InteractionError | undefined)?.code;
      if (code !== 10062 && code !== "10062") recordError("reply", error);
    }
  }

  async function handleError(interaction: Interaction, error: unknown): Promise<void> {
    const code = (error as InteractionError | undefined)?.code;
    if (code === 10062 || code === "10062") return;
    if (error instanceof BotApiError) {
      if (
        error.code === "API_UNREACHABLE" ||
        error.code === "INTERNAL" ||
        error.code === "UNAVAILABLE" ||
        error.code === "UNAUTHENTICATED"
      ) {
        recordError("api", error);
      }
      await sendSafe(interaction, error.message, true);
      return;
    }
    recordError("interaction", error);
    await sendSafe(interaction, "Something went wrong. Try again in a moment.", true);
  }

  function formatUptime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  }

  type HealthCheck = {
    apiReachable: boolean;
    apiLatencyMs: number | null;
    dbUp: boolean | null;
    apiError: string | null;
    botConnected: boolean;
    gatewayPingMs: number;
    uptimeSeconds: number;
    commandsRegistered: number;
  };

  // The bot checks itself, then asks the API health route. That route runs
  // SELECT 1, so a good answer means the API and the database both work.
  async function collectHealth(): Promise<HealthCheck> {
    const started = Date.now();
    let apiReachable = false;
    let apiLatencyMs: number | null = null;
    let dbUp: boolean | null = null;
    let apiError: string | null = null;
    try {
      const health = await api.health();
      apiReachable = health.status === "ok";
      apiLatencyMs = Date.now() - started;
      dbUp = health.db === "up";
    } catch (error) {
      apiReachable = false;
      apiError = errorMessage(error);
    }
    return {
      apiReachable,
      apiLatencyMs,
      dbUp,
      apiError,
      botConnected: connected,
      gatewayPingMs: Math.round(client.ws.ping),
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      commandsRegistered,
    };
  }

  function healthLines(health: HealthCheck): {
    allOk: boolean;
    api: string;
    database: string;
    bot: string;
    uptime: string;
  } {
    const allOk = health.apiReachable && health.dbUp === true && health.botConnected;
    const api = health.apiReachable
      ? `Online (${health.apiLatencyMs} ms)`
      : `Offline${health.apiError ? `: ${health.apiError}` : ""}`;
    const database =
      health.dbUp === null ? "Unknown (API is offline)" : health.dbUp ? "Up" : "Down";
    const bot = health.botConnected
      ? `Connected (gateway ping ${health.gatewayPingMs} ms)`
      : "Disconnected";
    return { allOk, api, database, bot, uptime: formatUptime(health.uptimeSeconds) };
  }

  async function handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    // Acknowledge before making any API request; Discord expires unacknowledged
    // interactions after a few seconds.
    await interaction.deferReply({
      ...(interaction.commandName === "status" || interaction.commandName === "shop"
        ? { flags: MessageFlags.Ephemeral }
        : {}),
    });
    const name = interaction.commandName;
    const identity = discordIdentity(interaction);

    if (name === "start") {
      const { profile, created } = await api.startPlayer(identity);
      const title = created ? "Welcome to AlTycoon" : "Welcome back";
      const description = created
        ? `Your account is ready. You start with **$${profile.money}**, a **Wooden Pickaxe** and a full energy bar for mining. Use \`/mine\` to find your first ore.`
        : `You already have an account. Balance: **$${profile.money}**, level **${profile.level}**. Use \`/mine\` to keep going.`;
      await interaction.editReply({ embeds: [{ title, description, color: 0x2dd4bf }] });
      return;
    }

    if (name === "status") {
      const health = await collectHealth();
      const lines = healthLines(health);
      await interaction.editReply({
        embeds: [
          {
            title: lines.allOk ? "AlTycoon status · all systems work" : "AlTycoon status · a check failed",
            color: lines.allOk ? 0x2dd4bf : 0xef4444,
            fields: [
              { name: "API", value: lines.api, inline: true },
              { name: "Database", value: lines.database, inline: true },
              { name: "Discord bot", value: lines.bot, inline: true },
              { name: "Uptime", value: lines.uptime, inline: true },
              { name: "Commands registered", value: `${health.commandsRegistered}`, inline: true },
            ],
          },
        ],
      });
      return;
    }

    if (name === "profile") {
      const profile = await api.getProfile(identity.discordId);
      await interaction.editReply({ embeds: [profileEmbed(profile)] });
      return;
    }

    if (name === "mine") {
      const result = await api.mine(identity.discordId);
      const levelLine = result.leveledUp
        ? `\n**Level up!** You are now level **${result.level}**.`
        : "";
      const drops = result.items.length
        ? result.items
            .map(({ item, quantity }) => `${emoji.format(item.emojiName)} **${quantity}x ${item.name}**`)
            .join("\n")
        : "No ore was broken.";
      const failedLine =
        result.failedSwings > 0
          ? `\n${result.failedSwings} swing${result.failedSwings === 1 ? "" : "s"} failed on ore that is too hard for your pickaxe.`
          : "";
      await interaction.editReply({
        embeds: [
          {
            title: `Mining results · ${result.mineName}`,
            description: `${drops}${failedLine}\n\n+**${result.xpGained} XP** · ${result.xp}/${result.xpToNext} XP${levelLine}\nNext mine: <t:${Math.floor(new Date(result.cooldownExpiresAt).getTime() / 1000)}:R>`,
            color: 0x2dd4bf,
          },
        ],
      });
      return;
    }

    if (name === "explore") {
      const result = await api.explore(identity.discordId);
      const levelLine = result.leveledUp
        ? `\n**Level up!** You are now level **${result.level}**.`
        : "";
      const drops = result.items
        .map(({ item, quantity }) => `${emoji.format(item.emojiName)} **${quantity}x ${item.name}** (sells for $${item.sellPrice})`)
        .join("\n");
      await interaction.editReply({
        embeds: [
          {
            title: "Exploration results · 10 rolls",
            description: `${drops}\n\n+**${result.xpGained} XP** · ${result.xp}/${result.xpToNext} XP${levelLine}\nNext explore: <t:${Math.floor(new Date(result.cooldownExpiresAt).getTime() / 1000)}:R>`,
            color: 0x2dd4bf,
          },
        ],
      });
      return;
    }

    if (name === "manufacture") {
      const current = await api.getManufacturing(identity.discordId);
      if (!current.job) {
        const recipeArg = interaction.options.getString("recipe")?.trim();
        const quantity = interaction.options.getInteger("quantity") ?? 1;
        if (!recipeArg) {
          await interaction.editReply({
            embeds: [
              {
                title: "Manufacturing recipes",
                description: recipeListText(current.config.recipes),
                color: 0x2dd4bf,
              },
            ],
          });
          return;
        }
        const recipe = findRecipe(current.config.recipes, recipeArg);
        if (!recipe) {
          await interaction.editReply({
            content: `I could not find the recipe **${recipeArg}**.\n${recipeListText(current.config.recipes)}`,
          });
          return;
        }
        const started = await api.startManufacturing(identity.discordId, {
          recipeId: recipe.id,
          quantity,
        });
        const job = started.job;
        await interaction.editReply({
          embeds: [
            {
              title: "Manufacturing started",
              description: job
                ? `Used **${job.inputQuantity}x ${job.inputItemName}**.\n**${job.outputQuantity}x ${job.outputItemName}** will be ready <t:${Math.floor(new Date(job.readyAt).getTime() / 1000)}:R>.\nUse \`/manufacture\` again to collect it.${job.byproductChancePercent > 0 ? `\nByproduct chance: **${job.byproductChancePercent}%** per batch (${job.byproductQuantity}x ${job.byproductItemName ?? job.byproductItemId}).` : ""}`
                : "Your manufacturing job has started.",
              color: 0x2dd4bf,
            },
          ],
        });
        return;
      }
      if (current.job.ready) {
        const result = await api.collectManufacturing(identity.discordId);
        const byproductLine = result.byproduct
          ? `\nByproduct: ${emoji.format(result.byproduct.item.emojiName)} **${result.byproduct.quantity}x ${result.byproduct.item.name}**`
          : "\nNo byproduct this time.";
        await interaction.editReply({
          embeds: [
            {
              title: "Manufacturing collected",
              description: `Produced ${emoji.format(result.output.item.emojiName)} **${result.output.quantity}x ${result.output.item.name}**.${byproductLine}`,
              color: 0x2dd4bf,
            },
          ],
        });
        return;
      }
      const job = current.job;
      await interaction.editReply({
        embeds: [
          {
            title: "Manufacturing in progress",
            description: `**${job.outputQuantity}x ${job.outputItemName}** is ready <t:${Math.floor(new Date(job.readyAt).getTime() / 1000)}:R> (${job.remainingSeconds}s).\nUse \`/manufacture\` again to collect it.`,
            color: 0x2dd4bf,
          },
        ],
      });
      return;
    }

    if (name === "inventory") {
      const inv = await api.getInventory(identity.discordId);
      const lines =
        inv.entries.length === 0
          ? "Your inventory is empty. Use `/mine` to find resources."
          : inv.entries
              .map(
                (entry) =>
                  `${emoji.format(entry.emojiName)} **${entry.name}** — ${entry.quantity} (sells for $${entry.sellPrice} each)`,
              )
              .join("\n");
      await interaction.editReply({
        embeds: [
          {
            title: "Inventory",
            description: `${lines}\n\nCapacity: **${inv.totalQuantity}/${inv.capacity}**`,
            color: 0x2dd4bf,
          },
        ],
      });
      return;
    }

    if (name === "upgrade") {
      const result = await api.upgradeInventory(identity.discordId);
      const next = result.nextUpgrade
        ? ` Next upgrade: +${result.nextUpgrade.capacityIncrease} slots for $${result.nextUpgrade.moneyCost} and ${result.nextUpgrade.itemQuantity}x ${result.nextUpgrade.itemName}.`
        : " You have reached the maximum inventory capacity.";
      await interaction.editReply({ embeds: [{ title: "Inventory upgraded", description: `Capacity increased from **${result.previousCapacity}** to **${result.capacity}**. Paid **$${result.moneySpent}** and ${result.itemQuantity}x ${result.itemId ? emoji.format(result.itemId) : ""} **${result.itemName ?? "material"}**.${next}`, color: 0x2dd4bf }] });
      return;
    }

    if (name === "sell") {
      const itemId = interaction.options.getString("item") ?? undefined;
      const amount = interaction.options.getInteger("amount") ?? undefined;
      if (!itemId) {
        if (amount !== undefined) {
          await interaction.editReply({ content: "Pick an item when you give an amount." });
          return;
        }
        const result = await api.sell(identity.discordId, {});
        await interaction.editReply({
          embeds: [
            {
              title: "Sold everything",
              description: `Sold **${result.totalQuantity} items** for **$${result.amount}**.\nNew balance: **$${result.balanceAfter}**.`,
              color: 0x2dd4bf,
            },
          ],
        });
        return;
      }
      const result = await api.sell(identity.discordId, {
        itemId,
        ...(amount !== undefined ? { quantity: amount } : {}),
      });
      const line = result.sold[0];
      await interaction.editReply({
        embeds: [
          {
            title: "Item sold",
            description: `Sold **${line?.quantity ?? 0}x ${line?.name ?? itemId}** for **$${result.amount}**.\nNew balance: **$${result.balanceAfter}**.`,
            color: 0x2dd4bf,
          },
        ],
      });
      return;
    }

    if (name === "shop") {
      const shop = await api.getShop();
      if (!shop.enabled) {
        await interaction.editReply({
          content: "The shop is closed right now.",
        });
        return;
      }
      if (shop.equipment.length === 0) {
        await interaction.editReply({
          content: "The shop is empty right now.",
        });
        return;
      }
      const menu = new StringSelectMenuBuilder()
        .setCustomId("shop:buy")
        .setPlaceholder("Buy or equip a pickaxe")
        .addOptions(
          shop.equipment.slice(0, 25).map((item) =>
            new StringSelectMenuOptionBuilder()
              .setLabel(`${item.name} — $${item.price}`)
              .setDescription(`${item.miningMultiplier}x mining · level ${item.requiredLevel}+`)
              .setValue(item.id),
          ),
        );
      await interaction.editReply({
        embeds: [shopEmbed(shop.equipment)],
        components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
      });
      return;
    }

    if (name === "leaderboard") {
      const sort = interaction.options.getString("sort") ?? "money";
      const sortBy: LeaderboardQueryInput["sortBy"] =
        sort === "xp" || sort === "level" ? sort : "money";
      const { players } = await api.leaderboard({ sortBy, limit: LEADERBOARD_SIZE });
      const lines =
        players.length === 0
          ? "No players yet."
          : players
              .map((row, index) => {
                const label = row.username ? `@${row.username}` : row.displayName || row.discordId;
                const value =
                  sortBy === "money"
                    ? `$${row.money}`
                    : sortBy === "xp"
                      ? `${row.xp} XP`
                      : `level ${row.level}`;
                return `**${index + 1}.** ${label} — ${value}`;
              })
              .join("\n");
      await interaction.editReply({
        embeds: [{ title: `Leaderboard · ${sortBy}`, description: lines, color: 0x2dd4bf }],
      });
      return;
    }

    await interaction.editReply({ content: "That command does not exist." });
  }

  async function handleMessageCommand(message: Message): Promise<void> {
    if (message.author.bot || !message.content.startsWith(MESSAGE_COMMAND_PREFIX)) return;
    const command = findMessageCommand(message.content.slice(MESSAGE_COMMAND_PREFIX.length));
    if (!command) return;

    const identity = {
      discordId: message.author.id,
      username: message.author.username,
      displayName: message.author.globalName ?? message.author.username,
    };
    const reply = async (content: string) => {
      // Discord limits message content to 2,000 characters. Split on line
      // boundaries where possible, and hard-split unusually long single lines.
      const chunks: string[] = [];
      let chunk = "";
      for (const line of content.split("\n")) {
        let remaining = line;
        while (remaining.length > 2_000) {
          if (chunk) chunks.push(chunk);
          chunks.push(remaining.slice(0, 2_000));
          remaining = remaining.slice(2_000);
          chunk = "";
        }
        const candidate = chunk ? `${chunk}\n${remaining}` : remaining;
        if (candidate.length > 2_000) {
          if (chunk) chunks.push(chunk);
          chunk = remaining;
        } else {
          chunk = candidate;
        }
      }
      if (chunk || chunks.length === 0) chunks.push(chunk);
      for (const part of chunks) await message.reply({ content: part });
    };
    const name = command.name;

    if (name === "start") {
      const { profile, created } = await api.startPlayer(identity);
      await reply(`${created ? "Welcome to AlTycoon!" : "Welcome back!"} Balance: **$${profile.money}**, level **${profile.level}**. Use \`!mine\` to keep going.`);
    } else if (name === "status") {
      const health = await collectHealth();
      const lines = healthLines(health);
      await reply(`**AlTycoon status**\nAPI: **${lines.api}**\nDatabase: **${lines.database}**\nBot: **${lines.bot}**\nUptime: **${lines.uptime}**`);
    } else if (name === "profile") {
      const profile = await api.getProfile(identity.discordId);
      const pickaxe = profile.currentEquipment?.name ?? "None";
      await reply(`**${profile.displayName || profile.username || "Miner profile"}**\nMoney: **$${profile.money}** · Level: **${profile.level}** · XP: **${profile.xp}/${profile.xpToNext}** · Pickaxe: **${pickaxe}** · Mined: **${profile.stats.totalMined}**`);
    } else if (name === "mine") {
      const result = await api.mine(identity.discordId);
      const levelLine = result.leveledUp ? ` Level up! You are now level **${result.level}**.` : "";
      const drops = result.items.length
        ? result.items.map(({ item, quantity }) => `${emoji.format(item.emojiName)} **${quantity}x ${item.name}**`).join("\n")
        : "No ore was broken.";
      const failedLine = result.failedSwings > 0 ? `\n${result.failedSwings} swing${result.failedSwings === 1 ? "" : "s"} failed on ore that is too hard for your pickaxe.` : "";
      await reply(`**Mining results · ${result.mineName}**\n${drops}${failedLine}\n\n+**${result.xpGained} XP** (${result.xp}/${result.xpToNext} XP).${levelLine} Next mine: <t:${Math.floor(new Date(result.cooldownExpiresAt).getTime() / 1000)}:R>`);
    } else if (name === "explore") {
      const result = await api.explore(identity.discordId);
      const levelLine = result.leveledUp ? ` Level up! You are now level **${result.level}**.` : "";
      const drops = result.items
        .map(({ item, quantity }) => `${emoji.format(item.emojiName)} **${quantity}x ${item.name}** (sells for $${item.sellPrice})`)
        .join("\n");
      await reply(`**Exploration results · 10 rolls**\n${drops}\n\n+**${result.xpGained} XP** (${result.xp}/${result.xpToNext} XP).${levelLine} Next explore: <t:${Math.floor(new Date(result.cooldownExpiresAt).getTime() / 1000)}:R>`);
    } else if (name === "manufacture") {
      const current = await api.getManufacturing(identity.discordId);
      if (!current.job) {
        const recipeArg = command.args[0];
        const quantityArg = command.args[1];
        if (!recipeArg) {
          await reply(`**Manufacturing recipes**\n${recipeListText(current.config.recipes)}`);
          return;
        }
        if (command.args.length > 2 || (quantityArg !== undefined && (!/^\d+$/.test(quantityArg) || Number(quantityArg) < 1))) {
          await reply("Use `!manufacture <recipe> [quantity]`, for example `!manufacture pure_iron 5`.");
          return;
        }
        const recipe = findRecipe(current.config.recipes, recipeArg);
        if (!recipe) {
          await reply(`I could not find the recipe **${recipeArg}**.\n${recipeListText(current.config.recipes)}`);
          return;
        }
        const started = await api.startManufacturing(identity.discordId, {
          recipeId: recipe.id,
          ...(quantityArg ? { quantity: Number(quantityArg) } : {}),
        });
        const job = started.job;
        await reply(
          job
            ? `**Manufacturing started**\nUsed **${job.inputQuantity}x ${job.inputItemName}**. **${job.outputQuantity}x ${job.outputItemName}** will be ready <t:${Math.floor(new Date(job.readyAt).getTime() / 1000)}:R>. Use \`!manufacture\` again to collect it.${job.byproductChancePercent > 0 ? ` Byproduct chance: **${job.byproductChancePercent}%** per batch (${job.byproductQuantity}x ${job.byproductItemName ?? job.byproductItemId}).` : ""}`
            : "Your manufacturing job has started.",
        );
      } else if (current.job.ready) {
        const result = await api.collectManufacturing(identity.discordId);
        const byproductLine = result.byproduct
          ? ` Byproduct: ${emoji.format(result.byproduct.item.emojiName)} **${result.byproduct.quantity}x ${result.byproduct.item.name}**.`
          : " No byproduct this time.";
        await reply(`**Manufacturing collected**\nProduced ${emoji.format(result.output.item.emojiName)} **${result.output.quantity}x ${result.output.item.name}**.${byproductLine}`);
      } else {
        const job = current.job;
        await reply(`**Manufacturing in progress**\n**${job.outputQuantity}x ${job.outputItemName}** is ready <t:${Math.floor(new Date(job.readyAt).getTime() / 1000)}:R> (${job.remainingSeconds}s). Use \`!manufacture\` again to collect it.`);
      }
    } else if (name === "inventory") {
      const inv = await api.getInventory(identity.discordId);
      const lines = inv.entries.length === 0 ? "Your inventory is empty. Use `!mine` to find resources." : inv.entries.map((entry) => `${emoji.format(entry.emojiName)} **${entry.name}** — ${entry.quantity} (sells for $${entry.sellPrice} each)`).join("\n");
      await reply(`${lines}\n\nCapacity: **${inv.totalQuantity}/${inv.capacity}**`);
    } else if (name === "upgrade") {
      const result = await api.upgradeInventory(identity.discordId);
      const next = result.nextUpgrade ? ` Next upgrade: +${result.nextUpgrade.capacityIncrease} slots for $${result.nextUpgrade.moneyCost} and ${result.nextUpgrade.itemQuantity}x ${result.nextUpgrade.itemName}.` : " You have reached the maximum inventory capacity.";
      await reply(`**Inventory upgraded** Capacity increased from **${result.previousCapacity}** to **${result.capacity}**. Paid **$${result.moneySpent}** and ${result.itemQuantity}x ${result.itemName ?? "material"}.${next}`);
    } else if (name === "sell") {
      const [itemArg, amountArg] = command.args;
      if (amountArg && (!/^\d+$/.test(amountArg) || Number(amountArg) < 1)) {
        await reply("Amount must be a positive whole number. Usage: `!sell [item] [amount]`");
        return;
      }
      if (!itemArg) {
        const result = await api.sell(identity.discordId, {});
        await reply(`Sold **${result.totalQuantity} items** for **$${result.amount}**. New balance: **$${result.balanceAfter}**.`);
        return;
      }
      const inv = await api.getInventory(identity.discordId);
      const query = command.args.slice(0, amountArg ? -1 : undefined).join(" ").toLowerCase();
      const entry = inv.entries.find((candidate) => candidate.itemId.toLowerCase() === query || candidate.name.toLowerCase() === query || candidate.itemId.toLowerCase().includes(query) || candidate.name.toLowerCase().includes(query));
      if (!entry) {
        await reply(`I couldn't find **${query}** in your inventory.`);
        return;
      }
      const result = await api.sell(identity.discordId, { itemId: entry.itemId, ...(amountArg ? { quantity: Number(amountArg) } : {}) });
      const line = result.sold[0];
      await reply(`Sold **${line?.quantity ?? 0}x ${line?.name ?? entry.name}** for **$${result.amount}**. New balance: **$${result.balanceAfter}**.`);
    } else if (name === "shop") {
      const shop = await api.getShop();
      const shopText = !shop.enabled
        ? "The shop is closed right now."
        : shop.equipment.length === 0
          ? "The shop is empty right now."
          : `**Pickaxe shop**\n${shop.equipment.map((item) => `${item.name} — $${item.price} · ${item.miningMultiplier}x · level ${item.requiredLevel}+`).join("\n")}\nUse /shop to buy or equip a pickaxe.`;
      await reply(shopText);
    } else if (name === "leaderboard") {
      const requestedSort = command.args[0]?.toLowerCase();
      const sortBy: LeaderboardQueryInput["sortBy"] = requestedSort === "xp" || requestedSort === "level" ? requestedSort : "money";
      const { players } = await api.leaderboard({ sortBy, limit: LEADERBOARD_SIZE });
      const lines = players.length === 0 ? "No players yet." : players.map((row, index) => {
        const label = row.username ? `@${row.username}` : row.displayName || row.discordId;
        const value = sortBy === "money" ? `$${row.money}` : sortBy === "xp" ? `${row.xp} XP` : `level ${row.level}`;
        return `**${index + 1}.** ${label} — ${value}`;
      }).join("\n");
      await reply(`**Leaderboard · ${sortBy}**\n${lines}`);
    }
  }

  async function handleMessage(message: Message): Promise<void> {
    try {
      await handleMessageCommand(message);
    } catch (error) {
      const content = error instanceof BotApiError ? error.message : "Something went wrong. Try again in a moment.";
      if (!(error instanceof BotApiError)) recordError("message command", error);
      await message.reply({ content }).catch((replyError) => recordError("message reply", replyError));
    }
  }

  async function handleShopBuy(interaction: Interaction): Promise<void> {
    if (!interaction.isStringSelectMenu()) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const identity = discordIdentity(interaction);
    const equipmentId = interaction.values[0];
    if (!equipmentId) return;

    let message: string;
    try {
      const result = await api.buyEquipment(identity.discordId, { equipmentId });
      message = `Bought **${result.equipment.name}** (${result.equipment.miningMultiplier}x). It is equipped. Balance: **$${result.money}**.`;
    } catch (error) {
      if (error instanceof BotApiError && error.code === "ALREADY_OWNED") {
        const equipped = await api.equipEquipment(identity.discordId, { equipmentId });
        message = `You already own **${equipped.name}**. It is equipped now.`;
      } else {
        throw error;
      }
    }
    await interaction.editReply({ content: message });
  }

  async function handleAutocomplete(interaction: Interaction): Promise<void> {
    if (!interaction.isAutocomplete()) return;
    const focused = interaction.options.getFocused(true);
    if (!(
      (interaction.commandName === "sell" && focused.name === "item") ||
      (interaction.commandName === "manufacture" && focused.name === "recipe")
    )) return;

    try {
      const identity = discordIdentity(interaction);
      const typed = String(focused.value).toLowerCase();
      if (interaction.commandName === "manufacture") {
        const status = await api.getManufacturing(identity.discordId);
        const choices = status.config.recipes
          .filter(
            (recipe) =>
              recipe.isActive &&
              (recipe.id.toLowerCase().includes(typed) ||
                recipe.outputItemName.toLowerCase().includes(typed)),
          )
          .slice(0, DISCORD_SELL_AUTOCOMPLETE_LIMIT)
          .map((recipe) => ({
            name: `${recipe.outputItemName} (${recipe.id})`.slice(0, 100),
            value: recipe.id,
          }));
        await interaction.respond(choices);
        return;
      }
      const inv = await api.getInventory(identity.discordId);
      const choices = inv.entries
        .filter(
          (entry) =>
            entry.sellPrice > 0 &&
            (entry.itemId.includes(typed) || entry.name.toLowerCase().includes(typed)),
        )
        .slice(0, DISCORD_SELL_AUTOCOMPLETE_LIMIT)
        .map((entry) => ({
          name: `${entry.name} (${entry.quantity})`.slice(0, 100),
          value: entry.itemId,
        }));
      await interaction.respond(choices);
    } catch {
      await interaction.respond([]).catch(() => undefined);
    }
  }

  async function handleInteraction(interaction: Interaction): Promise<void> {
    try {
      if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction);
        return;
      }
      if (interaction.isChatInputCommand()) {
        await handleCommand(interaction);
        return;
      }
      if (interaction.isStringSelectMenu() && interaction.customId === "shop:buy") {
        await handleShopBuy(interaction);
      }
    } catch (error) {
      await handleError(interaction, error);
    }
  }

  client.once(Events.ClientReady, (readyClient) => {
    connected = true;
    lastConnectedAt = new Date().toISOString();
    const appId = readyClient.application?.id ?? config.applicationId ?? null;
    if (appId) emoji.setApplicationId(appId);
    console.log(`[bot] connected as ${readyClient.user.tag}`);
    void (async () => {
      const application = readyClient.application;
      if (!application) {
        recordError("registerCommands", new Error("The Discord application is not available."));
      } else {
        try {
          const data = COMMAND_DEFINITIONS.map((command) => command.toJSON());
          await application.commands.set(data);
          commandsRegistered = data.length;
        } catch (error) {
          recordError("registerCommands", error);
        }
      }
      await refreshEmojisAndReport(true);
    })();
  });

  client.on(Events.InteractionCreate, (interaction) => {
    void handleInteraction(interaction);
  });
  client.on(Events.MessageCreate, (message) => {
    void handleMessage(message);
  });
  client.on(Events.ShardDisconnect, () => {
    connected = false;
  });
  client.on(Events.ShardResume, () => {
    connected = true;
  });
  client.on(Events.Error, (error) => {
    recordError("gateway", error);
  });
  client.on(Events.ShardError, (error) => {
    recordError("shard", error);
  });

  let heartbeatBusy = false;
  const heartbeat = setInterval(() => {
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    void (async () => {
      try {
        const ack = await reportStatus();
        if (ack?.refreshEmojis && connected) await refreshEmojisAndReport(true);
      } finally {
        heartbeatBusy = false;
      }
    })();
  }, DISCORD_STATUS_HEARTBEAT_MS);

  let stopping = false;
  async function shutdown(signal: string): Promise<void> {
    if (stopping) return;
    stopping = true;
    console.log(`[bot] ${signal}, stopping.`);
    clearInterval(heartbeat);
    connected = false;
    await reportStatus();
    await client.destroy();
    process.exit(0);
  }
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await client.login(config.token);
  } catch (error) {
    connected = false;
    recordError("login", error);
    console.error("[bot] Discord login failed. Check DISCORD_BOT_TOKEN.");
    await reportStatus();
    clearInterval(heartbeat);
    await client.destroy();
    process.exitCode = 1;
  }
}

void main().catch((error) => {
  console.error(`[bot] ${errorMessage(error)}`);
  process.exitCode = 1;
});

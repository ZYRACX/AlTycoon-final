import { SlashCommandBuilder } from "discord.js";

// The player-facing slash commands. Definitions are registered globally once
// when the bot connects. The API decides every game rule and reward.
export const COMMAND_DEFINITIONS = [
  new SlashCommandBuilder().setName("start").setDescription("Create your AlTycoon account"),
  new SlashCommandBuilder()
    .setName("profile")
    .setDescription("Show your balance, level and pickaxe"),
  new SlashCommandBuilder().setName("mine").setDescription("Mine one resource"),
  new SlashCommandBuilder()
    .setName("explore")
    .setDescription("Explore for scrap materials"),
  new SlashCommandBuilder()
    .setName("manufacture")
    .setDescription("Turn ore into pure metal")
    .addStringOption((option) =>
      option
        .setName("recipe")
        .setDescription("Recipe to make, for example pure_iron. Leave empty to see recipes or collect.")
        .setRequired(false)
        .setAutocomplete(true),
    )
    .addIntegerOption((option) =>
      option
        .setName("quantity")
        .setDescription("How many batches to make. Default: 1.")
        .setMinValue(1)
        .setMaxValue(1_000)
        .setRequired(false),
    ),
  new SlashCommandBuilder().setName("inventory").setDescription("Show your inventory"),
  new SlashCommandBuilder().setName("upgrade").setDescription("Upgrade your inventory capacity with money and materials"),
  new SlashCommandBuilder()
    .setName("sell")
    .setDescription("Sell one item or everything that can be sold")
    .addStringOption((option) =>
      option
        .setName("item")
        .setDescription("Pick an item to sell. Leave empty to sell all.")
        .setRequired(false)
        .setAutocomplete(true),
    )
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("How many to sell. Default: all of that item.")
        .setMinValue(1)
        .setRequired(false),
    ),
  new SlashCommandBuilder().setName("shop").setDescription("Show pickaxes and buy one"),
  new SlashCommandBuilder()
    .setName("status")
    .setDescription("Check if the API, database and bot are working"),
  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Show the top players")
    .addStringOption((option) =>
      option
        .setName("sort")
        .setDescription("What to rank by")
        .setRequired(false)
        .addChoices(
          { name: "Money", value: "money" },
          { name: "XP", value: "xp" },
          { name: "Level", value: "level" },
        ),
    ),
];

// Message commands use the same canonical names as slash commands. Add aliases
// here when one command should respond to additional words.
export const MESSAGE_COMMANDS = [
  { name: "start", aliases: [] },
  { name: "profile", aliases: [] },
  { name: "mine", aliases: [] },
  { name: "explore", aliases: [] },
  { name: "manufacture", aliases: [] },
  { name: "inventory", aliases: [] },
  { name: "upgrade", aliases: [] },
  { name: "sell", aliases: [] },
  { name: "shop", aliases: [] },
  { name: "leaderboard", aliases: [] },
  { name: "status", aliases: [] },
] as const;

export const MESSAGE_COMMAND_PREFIX = "!";

export function findMessageCommand(input: string) {
  const [name, ...args] = input.trim().split(/\s+/);
  if (!name) return null;
  const command = MESSAGE_COMMANDS.find(
    (candidate) => candidate.name === name.toLowerCase() || (candidate.aliases as readonly string[]).includes(name.toLowerCase()),
  );
  return command ? { name: command.name, args } : null;
}

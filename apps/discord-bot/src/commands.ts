import { SlashCommandBuilder } from "discord.js";

// The player-facing slash commands. Definitions are registered globally once
// when the bot connects. The API decides every game rule and reward.
export const COMMAND_DEFINITIONS = [
  new SlashCommandBuilder().setName("start").setDescription("Create your AlTycoon account"),
  new SlashCommandBuilder()
    .setName("profile")
    .setDescription("Show your balance, level and pickaxe"),
  new SlashCommandBuilder().setName("mine").setDescription("Mine one resource"),
  new SlashCommandBuilder().setName("inventory").setDescription("Show your inventory"),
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

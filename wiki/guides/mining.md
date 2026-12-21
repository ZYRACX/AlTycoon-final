# Mining

Mining is the main way to get resources and XP. Right now there is one mine, the
**Starter Mine**.

## How to mine

Use `/mine` in Discord. You can also use `!mine`.

Each mining trip makes 10 swings at the ore in the mine. The bot shows the
resources you found, any swings that failed, and the XP you got.

## What you can find

Rarer resources are harder to break and sell for more money. Each ore has a
hardness. If your pickaxe power is lower than the ore hardness, that swing
breaks nothing.

| Resource | Rarity | Hardness | Base sell price |
| --- | --- | ---: | ---: |
| [Stone](../items/stone.md) | Common | 1.0 | $2 |
| [Coal](../items/coal.md) | Common | 1.0 | $5 |
| [Copper Ore](../items/copper_ore.md) | Uncommon | 1.0 | $12 |
| [Iron Ore](../items/iron_ore.md) | Uncommon | 1.2 | $25 |
| [Cobalt Ore](../items/cobalt_ore.md) | Rare | 1.5 | $50 |
| [Gold Ore](../items/gold_ore.md) | Rare | 2.0 | $80 |
| [Diamond](../items/diamond.md) | Very rare | 3.0 | $300 |

## Pickaxe power

Your pickaxe does not change how many items you get from one swing. It sets
your **mining power**, which decides which ore you can break.

- **Wooden Pickaxe (1.0):** Stone, Coal and Copper Ore.
- **Stone Pickaxe (1.2):** adds Iron Ore.
- **Iron Pickaxe (1.5):** adds Cobalt Ore.
- **Gold Pickaxe (2.0):** adds Gold Ore.
- **Diamond Pickaxe (3.0):** adds Diamond.

Buy better pickaxes in [the shop](shop.md).

## Cooldown

There is a short wait time between mining trips. The default wait is 30
seconds. The bot tells you when you can mine again if you try too early.

## Inventory

Your inventory can hold 100 items in total at the start. If your inventory is
full, you cannot mine. Sell some items with `/sell` to make space.

## Tips

- Mine often and sell common items like Stone and Coal to keep space free.
- Smelt Copper Ore, Iron Ore, and Gold Ore into bars with
  [manufacturing](manufacturing.md) to earn more money.
- Upgrade your pickaxe in [the shop](shop.md) to reach harder ore.

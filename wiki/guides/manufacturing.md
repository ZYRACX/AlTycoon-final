# Manufacturing

Manufacturing turns ore into bars. Bars sell for more money than ore, but you
must wait for the job to finish.

## How to use it

Use `/manufacture` in Discord.

- **No job and no recipe:** shows the list of recipes.
- **No job and a recipe:** starts that recipe.
- **Job ready:** collects the bars and any bonus items.
- **Job still running:** shows the time left.

To start a job, give a recipe name and how many batches you want:

```text
/manufacture recipe:pure_iron quantity:5
```

The message command works the same way:

```text
!manufacture pure_iron 5
```

## Recipes

| Recipe name | Input per batch | Output per batch | Time per batch | Bonus per batch |
| --- | --- | --- | ---: | --- |
| `pure_copper` | 1 Copper Ore | 1 Copper Bar | 90 seconds | 20% chance of 1 Coal |
| `pure_iron` | 1 Iron Ore | 1 Iron Bar | 60 seconds | 25% chance of 1 Coal |
| `pure_gold` | 1 Gold Ore | 1 Gold Bar | 120 seconds | 10% chance of 1 Coal |

More batches take more time and use more ore. For example, 5 batches of
`pure_iron` use 5 Iron Ore and take 5 minutes.

## Rules

- You can have only one manufacturing job at a time.
- Your ore is used when you start the job.
- You cannot collect the bars before the job is ready.
- When you collect, the bars and any bonus Coal go into your inventory.
- If your inventory is full, you cannot collect. Sell some items to make space,
  then collect again.
- You can choose 1 to 1,000 batches for one job.

## Tips

- [Iron Bar](../items/iron_bar.md) is the fastest bar to make.
- All three bars sell for more than the ore used to make them.
- Keep some inventory space free before a job finishes so you can collect it.

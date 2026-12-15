export function formatMoney(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-US")}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export function formatDay(value: string): string {
  // YYYY-MM-DD from the api; show as "Dec 15" without time zone surprises.
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatMultiplier(value: number): string {
  return `${Number.isInteger(value) ? value.toFixed(1) : value.toFixed(2)}x`;
}

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function rarityTone(rarity: string): "default" | "good" | "info" | "warn" | "bad" {
  switch (rarity) {
    case "UNCOMMON":
      return "good";
    case "RARE":
      return "info";
    case "VERY_RARE":
      return "warn";
    case "LEGENDARY":
      return "bad";
    default:
      return "default";
  }
}

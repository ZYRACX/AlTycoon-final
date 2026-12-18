import { Search } from "lucide-react";
import { useState } from "react";
import {
  DEFAULT_SYSTEM_ITEM_WEIGHT,
  type ItemSource,
  type SystemConfigItem,
} from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { Badge, EmptyBlock } from "@/components/admin/primitives";
import { rarityTone, titleCase } from "@/lib/format";

const SOURCE_LABEL: Record<ItemSource, string> = {
  MINING: "Mining",
  EXPLORATION: "Exploration",
};

export function SystemItemPicker({
  source,
  items,
  weights,
  onChange,
  disabled,
}: {
  source: ItemSource;
  items: SystemConfigItem[];
  weights: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  disabled: boolean;
}) {
  const [search, setSearch] = useState("");
  const label = SOURCE_LABEL[source];
  const weightOf = (id: string) => Number(weights[id] ?? "0");
  const included = items.filter((item) => weightOf(item.id) > 0);
  const query = search.trim().toLowerCase();
  const available = items.filter((item) => {
    if (weightOf(item.id) > 0) return false;
    if (!query) return true;
    return item.name.toLowerCase().includes(query) || item.id.toLowerCase().includes(query);
  });

  function setWeight(id: string, value: string) {
    onChange({ ...weights, [id]: value });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="mb-1 text-sm font-semibold">
          In {label.toLowerCase()} ({included.length})
        </h3>
        <p className="mb-3 text-xs text-muted-foreground">
          Only these items can be found with this action. Remove sets the weight to zero when you
          save.
        </p>
        {items.length === 0 ? (
          <EmptyBlock>No catalog item exists yet. Create one on the Items page first.</EmptyBlock>
        ) : null}
        {items.length > 0 && included.length === 0 ? (
          <EmptyBlock>No item is in {label.toLowerCase()} yet. Add one from the catalog below.</EmptyBlock>
        ) : null}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {included.map((item) => (
            <div key={item.id} className="rounded-lg border p-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">{item.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{item.id}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={rarityTone(item.rarity)}>{titleCase(item.rarity)}</Badge>
                <Badge tone="good">In {label.toLowerCase()}</Badge>
                {item.obtainedFrom.length > 1 ? <Badge tone="info">Both systems</Badge> : null}
                {!item.isActive ? <Badge tone="bad">Disabled</Badge> : null}
              </div>
              <div className="mt-2 flex items-end gap-2">
                <div className="flex-1">
                  <Field
                    id={`${source.toLowerCase()}-weight-${item.id}`}
                    label="Weight"
                    type="number"
                    min={0}
                    step={1}
                    disabled={disabled}
                    value={weights[item.id] ?? "0"}
                    onChange={(event) => setWeight(item.id, event.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => setWeight(item.id, "0")}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-sm font-semibold">Add from catalog</h3>
        <p className="mb-3 text-xs text-muted-foreground">
          Add any catalog item to {label.toLowerCase()}. An item can belong to both systems. New
          items start with weight {DEFAULT_SYSTEM_ITEM_WEIGHT}.
        </p>
        {items.length > 0 ? (
          <div className="mb-3 max-w-xs">
            <Field
              id={`${source.toLowerCase()}-search`}
              label="Search catalog"
              placeholder="Item ID or name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        ) : null}
        {items.length > 0 && available.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            <Search className="mr-1 inline size-3.5" />
            No other item matches.
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {available.map((item) => (
            <div key={item.id} className="rounded-lg border border-dashed p-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">{item.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{item.id}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={rarityTone(item.rarity)}>{titleCase(item.rarity)}</Badge>
                {item.obtainedFrom.length > 0 ? (
                  <Badge tone="info">
                    In {item.obtainedFrom.map((value) => SOURCE_LABEL[value].toLowerCase()).join(", ")}
                  </Badge>
                ) : null}
                {!item.isActive ? <Badge tone="bad">Disabled</Badge> : null}
              </div>
              <div className="mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => setWeight(item.id, String(DEFAULT_SYSTEM_ITEM_WEIGHT))}
                >
                  Add to {label.toLowerCase()}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

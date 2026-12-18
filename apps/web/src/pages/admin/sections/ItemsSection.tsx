import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { ItemCreateInput, ItemListQueryInput, ItemSource, ItemView } from "@tycoon/shared";
import { ITEM_SOURCES, ItemCreateSchema } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { SelectField, TextAreaField, ToggleField } from "@/components/admin/form-controls";
import {
  Badge,
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Modal,
  PageHeader,
  Pagination,
  Panel,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useCreateItem,
  useDisableItem,
  useItems,
  useUpdateItem,
} from "@/features/admin/hooks/useItems";
import { formatMoney, rarityTone, titleCase } from "@/lib/format";

export function ItemsSection() {
  const canWrite = useCanWrite();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [rarity, setRarity] = useState("");
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] = useState<ItemListQueryInput["sortBy"]>("name");
  const [page, setPage] = useState(1);

  const query = useMemo<ItemListQueryInput>(() => {
    const out: ItemListQueryInput = { sortBy, sortDir: "asc", page, pageSize: 20 };
    if (search.trim()) out.query = search.trim();
    if (category) out.category = category as ItemListQueryInput["category"];
    if (rarity) out.rarity = rarity as ItemListQueryInput["rarity"];
    if (active) out.active = active as "true" | "false";
    return out;
  }, [search, category, rarity, active, sortBy, page]);

  const items = useItems(query);
  const disableItem = useDisableItem();
  const updateItem = useUpdateItem();
  const [editing, setEditing] = useState<ItemView | "new" | null>(null);
  const [disabling, setDisabling] = useState<ItemView | null>(null);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Items"
        description="The item registry. Editing metadata never rewrites old transactions."
        actions={
          canWrite ? (
            <Button type="button" size="sm" onClick={() => setEditing("new")}>
              <Plus /> New item
            </Button>
          ) : null
        }
      />

      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field
            id="items-search"
            label="Search"
            placeholder="Item ID or name"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <SelectField
            id="items-category"
            label="Category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            <option value="RESOURCE">Resource</option>
            <option value="MATERIAL">Material</option>
            <option value="TOOL">Tool</option>
            <option value="MISC">Misc</option>
          </SelectField>
          <SelectField
            id="items-rarity"
            label="Rarity"
            value={rarity}
            onChange={(event) => {
              setRarity(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All rarities</option>
            <option value="COMMON">Common</option>
            <option value="UNCOMMON">Uncommon</option>
            <option value="RARE">Rare</option>
            <option value="VERY_RARE">Very rare</option>
            <option value="LEGENDARY">Legendary</option>
          </SelectField>
          <SelectField
            id="items-active"
            label="State"
            value={active}
            onChange={(event) => {
              setActive(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </SelectField>
          <SelectField
            id="items-sort"
            label="Sort by"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as ItemListQueryInput["sortBy"]);
              setPage(1);
            }}
          >
            <option value="name">Name</option>
            <option value="sellPrice">Sell price</option>
            <option value="rarity">Rarity</option>
            <option value="createdAt">Created</option>
          </SelectField>
        </div>
      </Panel>

      <Panel title="Item registry" description={`${items.data?.total ?? 0} items`}>
        {items.isLoading ? <LoadingBlock rows={6} /> : null}
        {items.isError ? (
          <ErrorBlock message={adminErrorText(items.error)} onRetry={() => items.refetch()} />
        ) : null}
        {items.data && items.data.items.length === 0 ? (
          <EmptyBlock>
            <Search className="mx-auto mb-2 size-5 opacity-60" /> No item matches these filters.
          </EmptyBlock>
        ) : null}
        {items.data && items.data.items.length > 0 ? (
          <>
            <Table headers={["Item", "Category", "Rarity", "Obtained from", "Sell", "Buy", "Stack", "State", ""]}>
              {items.data.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2">
                    <div className="font-medium">{item.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {item.id} · emoji: {item.emojiName}
                    </div>
                  </td>
                  <td className="px-3 py-2">{titleCase(item.category)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={rarityTone(item.rarity)}>{titleCase(item.rarity)}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    {item.obtainedFrom.length === 0 ? (
                      <span className="text-xs text-muted-foreground">None</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {item.obtainedFrom.map((source) => (
                          <Badge key={source} tone={source === "MINING" ? "info" : "good"}>
                            {source === "MINING" ? "Mining" : "Exploration"}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatMoney(item.sellPrice)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatMoney(item.buyPrice)}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {item.stackable ? `Max ${item.maxStack}` : "Unique"}
                  </td>
                  <td className="px-3 py-2">
                    {item.isActive ? <Badge tone="good">Enabled</Badge> : <Badge tone="bad">Disabled</Badge>}
                  </td>
                  <td className="px-3 py-2">
                    {canWrite ? (
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(item)}>
                          <Pencil /> Edit
                        </Button>
                        {item.isActive ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDisabling(item)}
                          >
                            Disable
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={updateItem.isPending}
                            onClick={() => {
                              void updateItem
                                .mutateAsync({ id: item.id, input: { isActive: true } })
                                .then(() => toast.success(`${item.name} enabled.`))
                                .catch((error: unknown) => toast.error(adminErrorText(error)));
                            }}
                          >
                            Enable
                          </Button>
                        )}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </Table>
            <div className="mt-3">
              <Pagination
                page={items.data.page}
                totalPages={items.data.totalPages}
                total={items.data.total}
                onPage={setPage}
              />
            </div>
          </>
        ) : null}
      </Panel>

      {editing ? (
        <ItemFormModal item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}

      <ConfirmDialog
        open={disabling !== null}
        title="Disable item"
        message={`Disable ${disabling?.name ?? ""}? The item stays in historical records and inventory, but mining and grants cannot use it. You can enable it again later.`}
        confirmLabel="Disable item"
        destructive
        pending={disableItem.isPending}
        onCancel={() => setDisabling(null)}
        onConfirm={() => {
          const target = disabling;
          if (!target) return;
          void disableItem
            .mutateAsync(target.id)
            .then(() => {
              toast.success(`${target.name} disabled.`);
              setDisabling(null);
            })
            .catch((error: unknown) => {
              toast.error(adminErrorText(error));
              setDisabling(null);
            });
        }}
      />
    </div>
  );
}

function ItemFormModal({ item, onClose }: { item: ItemView | null; onClose: () => void }) {
  const createItem = useCreateItem();
  const updateItem = useUpdateItem();
  const isNew = item === null;

  const form = useForm<ItemCreateInput>({
    resolver: zodResolver(ItemCreateSchema),
    defaultValues: item
      ? {
          id: item.id,
          name: item.name,
          description: item.description,
          category: item.category,
          rarity: item.rarity,
          sellPrice: item.sellPrice,
          buyPrice: item.buyPrice,
          emojiName: item.emojiName,
          stackable: item.stackable,
          maxStack: item.maxStack,
          isActive: item.isActive,
          obtainedFrom: item.obtainedFrom,
        }
      : {
          id: "",
          name: "",
          description: "",
          category: "RESOURCE",
          rarity: "COMMON",
          sellPrice: 0,
          buyPrice: 0,
          emojiName: "",
          stackable: true,
          maxStack: 9999,
          isActive: true,
          obtainedFrom: [],
        },
  });

  const pending = createItem.isPending || updateItem.isPending;
  const errors = form.formState.errors;
  const sources = form.watch("obtainedFrom") ?? [];

  function toggleSource(source: ItemSource, checked: boolean) {
    const next = ITEM_SOURCES.filter((value) =>
      value === source ? checked : sources.includes(value),
    );
    form.setValue("obtainedFrom", next, { shouldDirty: true, shouldValidate: true });
  }

  async function submit(values: ItemCreateInput) {
    try {
      if (isNew) {
        await createItem.mutateAsync(values);
        toast.success(`Item ${values.id} created.`);
      } else {
        const { id: _id, ...input } = values;
        void _id;
        await updateItem.mutateAsync({ id: item.id, input });
        toast.success(`Item ${item.id} updated.`);
      }
      onClose();
    } catch (error) {
      toast.error(adminErrorText(error));
    }
  }

  return (
    <Modal
      open
      wide
      title={isNew ? "New item" : `Edit ${item.id}`}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="item-form" disabled={pending}>
            {pending ? "Saving..." : isNew ? "Create item" : "Save changes"}
          </Button>
        </>
      }
    >
      <form id="item-form" noValidate className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={form.handleSubmit(submit)}>
        <Field
          id="item-id"
          label="Item ID"
          placeholder="iron_ore"
          disabled={!isNew}
          error={errors.id?.message}
          {...form.register("id")}
        />
        <Field
          id="item-name"
          label="Name"
          placeholder="Iron Ore"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <div className="sm:col-span-2">
          <TextAreaField
            id="item-description"
            label="Description"
            error={errors.description?.message}
            {...form.register("description")}
          />
        </div>
        <SelectField id="item-category" label="Category" error={errors.category?.message} {...form.register("category")}>
          <option value="RESOURCE">Resource</option>
          <option value="MATERIAL">Material</option>
          <option value="TOOL">Tool</option>
          <option value="MISC">Misc</option>
        </SelectField>
        <SelectField id="item-rarity" label="Rarity" error={errors.rarity?.message} {...form.register("rarity")}>
          <option value="COMMON">Common</option>
          <option value="UNCOMMON">Uncommon</option>
          <option value="RARE">Rare</option>
          <option value="VERY_RARE">Very rare</option>
          <option value="LEGENDARY">Legendary</option>
        </SelectField>
        <Field
          id="item-sell"
          label="Selling price"
          type="number"
          min={0}
          step={1}
          error={errors.sellPrice?.message}
          {...form.register("sellPrice", { valueAsNumber: true })}
        />
        <Field
          id="item-buy"
          label="Buying price"
          type="number"
          min={0}
          step={1}
          error={errors.buyPrice?.message}
          {...form.register("buyPrice", { valueAsNumber: true })}
        />
        <Field
          id="item-emoji"
          label="Application emoji name"
          placeholder="iron_ore"
          error={errors.emojiName?.message}
          {...form.register("emojiName")}
        />
        <Field
          id="item-max-stack"
          label="Maximum stack"
          type="number"
          min={1}
          step={1}
          error={errors.maxStack?.message}
          {...form.register("maxStack", { valueAsNumber: true })}
        />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-sm font-medium">Obtained from</span>
          <div className="flex flex-wrap gap-4">
            {ITEM_SOURCES.map((source) => (
              <ToggleField
                key={source}
                id={`item-source-${source.toLowerCase()}`}
                label={source === "MINING" ? "Mining" : "Exploration"}
                hint={
                  source === "MINING"
                    ? "Can be found with /mine."
                    : "Can be found with /explore."
                }
                checked={sources.includes(source)}
                onChange={(event) => toggleSource(source, event.target.checked)}
              />
            ))}
          </div>
          {errors.obtainedFrom?.message ? (
            <p className="text-sm text-destructive">{errors.obtainedFrom.message}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            An item can belong to both systems. Adding a system gives the item a default weight in
            that system. Removing it removes its weight there.
          </p>
        </div>
        <ToggleField id="item-stackable" label="Stackable" hint="Stacks merge into one inventory row." {...form.register("stackable")} />
        <ToggleField id="item-active" label="Enabled" hint="Disabled items cannot be mined or granted." {...form.register("isActive")} />
      </form>
    </Modal>
  );
}

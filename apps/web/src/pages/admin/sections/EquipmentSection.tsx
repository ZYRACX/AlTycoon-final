import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { EquipmentCreateInput, EquipmentView } from "@tycoon/shared";
import { EquipmentCreateSchema } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { TextAreaField, ToggleField } from "@/components/admin/form-controls";
import {
  Badge,
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Modal,
  PageHeader,
  Panel,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useCreateEquipment,
  useDisableEquipment,
  useEquipment,
  useUpdateEquipment,
} from "@/features/admin/hooks/useEquipment";
import { formatMoney, formatMultiplier } from "@/lib/format";

export function EquipmentSection() {
  const canWrite = useCanWrite();
  const equipment = useEquipment();
  const disable = useDisableEquipment();
  const update = useUpdateEquipment();
  const [editing, setEditing] = useState<EquipmentView | "new" | null>(null);
  const [disabling, setDisabling] = useState<EquipmentView | null>(null);

  const rows = equipment.data?.equipment ?? [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Equipment"
        description="Pickaxes, prices, mining multipliers, unlock levels and availability."
        actions={
          canWrite ? (
            <Button type="button" size="sm" onClick={() => setEditing("new")}>
              <Plus /> New equipment
            </Button>
          ) : null
        }
      />

      <Panel title="Pickaxes">
        {equipment.isLoading ? <LoadingBlock rows={5} /> : null}
        {equipment.isError ? (
          <ErrorBlock message={adminErrorText(equipment.error)} onRetry={() => equipment.refetch()} />
        ) : null}
        {!equipment.isLoading && rows.length === 0 ? <EmptyBlock>No equipment defined yet.</EmptyBlock> : null}
        {rows.length > 0 ? (
          <Table headers={["Pickaxe", "Price", "Mining multiplier", "Required level", "State", ""]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-2">
                  <div className="font-medium">{row.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{row.id}</div>
                  {row.description ? (
                    <div className="mt-0.5 text-xs text-muted-foreground">{row.description}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2 tabular-nums">{formatMoney(row.price)}</td>
                <td className="px-3 py-2 tabular-nums">{formatMultiplier(row.miningMultiplier)}</td>
                <td className="px-3 py-2 tabular-nums">{row.requiredLevel}</td>
                <td className="px-3 py-2">
                  {row.isActive ? <Badge tone="good">Available</Badge> : <Badge tone="bad">Disabled</Badge>}
                </td>
                <td className="px-3 py-2">
                  {canWrite ? (
                    <div className="flex justify-end gap-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(row)}>
                        <Pencil /> Edit
                      </Button>
                      {row.isActive ? (
                        <Button type="button" size="sm" variant="ghost" onClick={() => setDisabling(row)}>
                          Disable
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={update.isPending}
                          onClick={() => {
                            void update
                              .mutateAsync({ id: row.id, input: { isActive: true } })
                              .then(() => toast.success(`${row.name} enabled.`))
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
        ) : null}
      </Panel>

      {editing ? (
        <EquipmentFormModal
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}

      <ConfirmDialog
        open={disabling !== null}
        title="Disable equipment"
        message={`Disable ${disabling?.name ?? ""}? It will leave the shop. Owners keep it in their collection.`}
        confirmLabel="Disable equipment"
        destructive
        pending={disable.isPending}
        onCancel={() => setDisabling(null)}
        onConfirm={() => {
          const target = disabling;
          if (!target) return;
          void disable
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

function EquipmentFormModal({ item, onClose }: { item: EquipmentView | null; onClose: () => void }) {
  const createEquipment = useCreateEquipment();
  const updateEquipment = useUpdateEquipment();
  const isNew = item === null;

  const form = useForm<EquipmentCreateInput>({
    resolver: zodResolver(EquipmentCreateSchema),
    defaultValues: item
      ? {
          id: item.id,
          name: item.name,
          description: item.description,
          price: item.price,
          miningMultiplier: item.miningMultiplier,
          requiredLevel: item.requiredLevel,
          isActive: item.isActive,
        }
      : {
          id: "",
          name: "",
          description: "",
          price: 0,
          miningMultiplier: 1,
          requiredLevel: 1,
          isActive: true,
        },
  });

  const pending = createEquipment.isPending || updateEquipment.isPending;
  const errors = form.formState.errors;

  async function submit(values: EquipmentCreateInput) {
    try {
      if (isNew) {
        await createEquipment.mutateAsync(values);
        toast.success(`Equipment ${values.id} created.`);
      } else {
        const { id: _id, ...input } = values;
        void _id;
        await updateEquipment.mutateAsync({ id: item.id, input });
        toast.success(`Equipment ${item.id} updated.`);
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
      title={isNew ? "New equipment" : `Edit ${item.id}`}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="equipment-form" disabled={pending}>
            {pending ? "Saving..." : isNew ? "Create equipment" : "Save changes"}
          </Button>
        </>
      }
    >
      <form
        id="equipment-form"
        noValidate
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        onSubmit={form.handleSubmit(submit)}
      >
        <Field
          id="equipment-id"
          label="Equipment ID"
          placeholder="stone_pickaxe"
          disabled={!isNew}
          error={errors.id?.message}
          {...form.register("id")}
        />
        <Field
          id="equipment-name"
          label="Name"
          placeholder="Stone Pickaxe"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <div className="sm:col-span-2">
          <TextAreaField
            id="equipment-description"
            label="Description"
            error={errors.description?.message}
            {...form.register("description")}
          />
        </div>
        <Field
          id="equipment-price"
          label="Price"
          type="number"
          min={0}
          step={1}
          error={errors.price?.message}
          {...form.register("price", { valueAsNumber: true })}
        />
        <Field
          id="equipment-multiplier"
          label="Mining multiplier"
          type="number"
          min={0.1}
          step={0.1}
          error={errors.miningMultiplier?.message}
          {...form.register("miningMultiplier", { valueAsNumber: true })}
        />
        <Field
          id="equipment-level"
          label="Required level"
          type="number"
          min={1}
          step={1}
          error={errors.requiredLevel?.message}
          {...form.register("requiredLevel", { valueAsNumber: true })}
        />
        <div className="flex items-end pb-2">
          <ToggleField
            id="equipment-active"
            label="Available in the shop"
            hint="Disabled equipment cannot be bought."
            {...form.register("isActive")}
          />
        </div>
      </form>
    </Modal>
  );
}

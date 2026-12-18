import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { TextAreaField, ToggleField } from "@/components/admin/form-controls";
import {
  Badge,
  ConfirmDialog,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import { useExplorationConfig } from "@/features/admin/hooks/useExploration";
import { useSettings, useUpdateSettings } from "@/features/admin/hooks/useSettings";

type FormState = {
  startingMoney: string;
  miningCooldownSeconds: string;
  miningXp: string;
  xpPerLevelBase: string;
  inventoryCapacity: string;
  sellMultiplier: string;
  shopEnabled: boolean;
};

const EMPTY_FORM: FormState = {
  startingMoney: "",
  miningCooldownSeconds: "",
  miningXp: "",
  xpPerLevelBase: "",
  inventoryCapacity: "",
  sellMultiplier: "",
  shopEnabled: true,
};

export function SettingsSection() {
  const canWrite = useCanWrite();
  const settings = useSettings();
  const update = useUpdateSettings();
  const exploration = useExplorationConfig();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setForm({
      startingMoney: String(settings.data.startingMoney),
      miningCooldownSeconds: String(settings.data.miningCooldownSeconds),
      miningXp: String(settings.data.miningXp),
      xpPerLevelBase: String(settings.data.xpPerLevelBase),
      inventoryCapacity: String(settings.data.inventoryCapacity),
      sellMultiplier: String(settings.data.sellMultiplier),
      shopEnabled: settings.data.shopEnabled,
    });
  }, [settings.data]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function validate(): string | null {
    const wholeNumberFields: [keyof FormState, string, number][] = [
      ["startingMoney", "Starting money", 0],
      ["miningCooldownSeconds", "Mining cooldown", 1],
      ["miningXp", "Mining XP", 0],
      ["xpPerLevelBase", "Level progression base", 1],
      ["inventoryCapacity", "Inventory capacity", 1],
    ];
    for (const [key, label, min] of wholeNumberFields) {
      const raw = String(form[key]).trim();
      const value = Number(raw);
      if (raw === "" || !Number.isInteger(value) || value < min) {
        return `${label} must be a whole number of at least ${min}.`;
      }
    }
    const multiplierRaw = form.sellMultiplier.trim();
    const multiplier = Number(multiplierRaw);
    if (
      multiplierRaw === "" ||
      !Number.isFinite(multiplier) ||
      multiplier < 0.01 ||
      multiplier > 100
    ) {
      return "Item selling multiplier must be between 0.01 and 100.";
    }
    return null;
  }

  function review() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function save() {
    try {
      await update.mutateAsync({
        startingMoney: Number(form.startingMoney),
        miningCooldownSeconds: Number(form.miningCooldownSeconds),
        miningXp: Number(form.miningXp),
        xpPerLevelBase: Number(form.xpPerLevelBase),
        inventoryCapacity: Number(form.inventoryCapacity),
        sellMultiplier: Number(form.sellMultiplier),
        shopEnabled: form.shopEnabled,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Settings saved. New actions use them at once.");
      setConfirm(false);
      setReason("");
    } catch (caught) {
      setConfirm(false);
      toast.error(adminErrorText(caught));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Game configuration stored in PostgreSQL and read by every backend service."
      />

      <Panel title="Game settings">
        {settings.isLoading ? <LoadingBlock rows={5} /> : null}
        {settings.isError ? (
          <ErrorBlock message={adminErrorText(settings.error)} onRetry={() => settings.refetch()} />
        ) : null}
        {settings.data ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                id="settings-starting-money"
                label="Starting money"
                type="number"
                min={0}
                step={1}
                disabled={!canWrite}
                value={form.startingMoney}
                onChange={(event) => set("startingMoney", event.target.value)}
              />
              <Field
                id="settings-cooldown"
                label="Mining cooldown (seconds)"
                type="number"
                min={1}
                step={1}
                disabled={!canWrite}
                value={form.miningCooldownSeconds}
                onChange={(event) => set("miningCooldownSeconds", event.target.value)}
              />
              <Field
                id="settings-mining-xp"
                label="Mining XP reward"
                type="number"
                min={0}
                step={1}
                disabled={!canWrite}
                value={form.miningXp}
                onChange={(event) => set("miningXp", event.target.value)}
              />
              <Field
                id="settings-xp-base"
                label="Level progression base (XP per level = base × level)"
                type="number"
                min={1}
                step={1}
                disabled={!canWrite}
                value={form.xpPerLevelBase}
                onChange={(event) => set("xpPerLevelBase", event.target.value)}
              />
              <Field
                id="settings-capacity"
                label="Inventory capacity (total items)"
                type="number"
                min={1}
                step={1}
                disabled={!canWrite}
                value={form.inventoryCapacity}
                onChange={(event) => set("inventoryCapacity", event.target.value)}
              />
              <Field
                id="settings-sell-multiplier"
                label="Item selling multiplier"
                type="number"
                min={0.01}
                step={0.01}
                disabled={!canWrite}
                value={form.sellMultiplier}
                onChange={(event) => set("sellMultiplier", event.target.value)}
              />
            </div>

            <ToggleField
              id="settings-shop"
              label="Shop enabled"
              hint="When off, players cannot buy equipment."
              disabled={!canWrite}
              checked={form.shopEnabled}
              onChange={(event) => set("shopEnabled", event.target.checked)}
            />

            <TextAreaField
              id="settings-reason"
              label="Reason (recorded in the audit log)"
              disabled={!canWrite}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />

            {error ? <p className="text-sm text-destructive">{error}</p> : null}

            {canWrite ? (
              <div>
                <Button type="button" size="sm" onClick={review}>
                  Save settings
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Your role can view settings but not change them.
              </p>
            )}
          </div>
        ) : null}
      </Panel>

      <Panel title="Exploration configuration">
        {exploration.isLoading ? <LoadingBlock rows={3} /> : null}
        {exploration.isError ? (
          <ErrorBlock
            message={adminErrorText(exploration.error)}
            onRetry={() => exploration.refetch()}
          />
        ) : null}
        {exploration.data ? (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground">
              Cooldown: {exploration.data.cooldownSeconds}s · XP per exploration:{" "}
              {exploration.data.explorationXp}. Change weights on the Exploration page.
            </p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(exploration.data.weights).map(([id, weight]) => {
                const item = exploration.data?.items.find((row) => row.id === id);
                return (
                  <Badge key={id} tone="neutral">
                    {item?.name ?? id}: {weight}
                  </Badge>
                );
              })}
            </div>
          </div>
        ) : null}
      </Panel>

      <Panel title="First administrator">
        <p className="text-sm text-muted-foreground">
          There is no route that creates an administrator. The owner sets the flag in PostgreSQL
          after the account is registered:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-muted/50 p-3 text-xs">
          {`UPDATE "user" SET is_admin = true, admin_role = 'OWNER' WHERE username = 'your_name';`}
        </pre>
        <p className="mt-2 text-xs text-muted-foreground">
          Roles: OWNER (full access), ADMINISTRATOR (game and players), MODERATOR (inspect and
          restrict players), VIEWER (read-only). See docs/api.md §12.
        </p>
      </Panel>

      <ConfirmDialog
        open={confirm}
        title="Confirm settings change"
        message="Save these game settings? Every service reads the new values on the next action. This change is audited."
        confirmLabel="Save settings"
        pending={update.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void save();
        }}
      />
    </div>
  );
}

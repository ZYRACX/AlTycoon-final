import { Compass } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MAX_MINING_WEIGHTS } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { TextAreaField } from "@/components/admin/form-controls";
import {
  Badge,
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useExplorationConfig,
  useUpdateExplorationConfig,
} from "@/features/admin/hooks/useExploration";
import { rarityTone, titleCase } from "@/lib/format";

export function ExplorationSection() {
  const canWrite = useCanWrite();
  const config = useExplorationConfig();
  const update = useUpdateExplorationConfig();
  const itemRows = config.data?.items ?? [];

  const [weights, setWeights] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!config.data) return;
    const next: Record<string, string> = {};
    for (const item of config.data.items) {
      next[item.id] = String(config.data.weights[item.id] ?? 0);
    }
    setWeights(next);
  }, [config.data]);

  function review() {
    let total = 0;
    let included = 0;
    for (const item of itemRows) {
      const raw = weights[item.id] ?? "0";
      const value = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(value) || value < 0) {
        setError(`Weight for ${item.name} must be zero or more.`);
        return;
      }
      if (value > 0) {
        total += value;
        included += 1;
      }
    }
    if (total <= 0) {
      setError("At least one scrap item weight must be above zero.");
      return;
    }
    if (included > MAX_MINING_WEIGHTS) {
      setError(`You can add at most ${MAX_MINING_WEIGHTS} items to exploration.`);
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function save() {
    const parsedWeights: Record<string, number> = {};
    for (const item of itemRows) {
      const value = Number(weights[item.id] ?? 0);
      if (Number.isFinite(value) && value > 0) parsedWeights[item.id] = value;
    }
    try {
      await update.mutateAsync({
        weights: parsedWeights,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Exploration configuration saved.");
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
        title="Exploration"
        description="Exploration item weights. Changes apply to the Discord bot too."
      />

      <Panel title="Exploration configuration">
        {config.isLoading ? <LoadingBlock rows={4} /> : null}
        {config.isError ? (
          <ErrorBlock message={adminErrorText(config.error)} onRetry={() => config.refetch()} />
        ) : null}
        {config.data ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Compass className="size-4" />
              <span>
                Cooldown: {config.data.cooldownSeconds}s · XP per exploration:{" "}
                {config.data.explorationXp}
              </span>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Exploration items</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Set a weight above zero to include any item from the Items catalog in exploration.
                Weight 0 removes it from this system. Higher weight means a higher chance.
              </p>
              {itemRows.length === 0 ? (
                <EmptyBlock>
                No catalog item exists yet. Create one on the Items page first.
                </EmptyBlock>
              ) : null}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {itemRows.map((item) => {
                  const value = Number(weights[item.id] ?? "0");
                  const included = Number.isFinite(value) && value > 0;
                  return (
                    <div key={item.id} className="rounded-lg border p-3">
                      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{item.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">{item.id}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={rarityTone(item.rarity)}>{titleCase(item.rarity)}</Badge>
                        {included ? <Badge tone="good">In exploration</Badge> : null}
                        {!item.isActive ? <Badge tone="bad">Disabled</Badge> : null}
                      </div>
                      <div className="mt-2">
                        <Field
                          id={`exploration-weight-${item.id}`}
                          label="Weight"
                          type="number"
                          min={0}
                          step={1}
                          disabled={!canWrite}
                          value={weights[item.id] ?? "0"}
                          onChange={(event) =>
                            setWeights((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <TextAreaField
              id="exploration-reason"
              label="Reason (recorded in the audit log)"
              disabled={!canWrite}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            {canWrite ? (
              <div>
                <Button type="button" size="sm" onClick={review}>
                  Save exploration configuration
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Your role can view the configuration but not change it.
              </p>
            )}
          </div>
        ) : null}
      </Panel>

      <ConfirmDialog
        open={confirm}
        title="Confirm exploration configuration"
        message="Save new exploration item weights? This is audited."
        confirmLabel="Save configuration"
        pending={update.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void save();
        }}
      />
    </div>
  );
}

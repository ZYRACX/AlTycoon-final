import { Compass } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DEFAULT_SYSTEM_ITEM_WEIGHT, MAX_MINING_WEIGHTS } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/admin/form-controls";
import { SystemItemPicker } from "@/components/admin/SystemItemPicker";
import {
  ConfirmDialog,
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
      const raw = config.data.weights[item.id] ?? 0;
      const included = item.obtainedFrom.includes("EXPLORATION");
      next[item.id] = String(
        included ? (raw > 0 ? raw : DEFAULT_SYSTEM_ITEM_WEIGHT) : 0,
      );
    }
    setWeights(next);
  }, [config.data]);

  function review() {
    let included = 0;
    for (const item of itemRows) {
      const raw = weights[item.id] ?? "0";
      const value = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(value) || value < 0) {
        setError(`Weight for ${item.name} must be zero or more.`);
        return;
      }
      if (value > 0) {
        included += 1;
      }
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

            <SystemItemPicker
              source="EXPLORATION"
              items={itemRows}
              weights={weights}
              onChange={setWeights}
              disabled={!canWrite}
            />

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

import { Pickaxe } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MAX_MINING_WEIGHTS } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { TextAreaField } from "@/components/admin/form-controls";
import { HorizontalBars } from "@/components/admin/charts";
import {
  Badge,
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
  StatCard,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useMiningConfig,
  useMiningStatistics,
  useUpdateMiningConfig,
} from "@/features/admin/hooks/useMining";
import { formatDate, formatNumber, rarityTone, titleCase } from "@/lib/format";

export function MiningSection() {
  const canWrite = useCanWrite();
  const config = useMiningConfig();
  const statistics = useMiningStatistics();
  const update = useUpdateMiningConfig();
  const resourceRows = config.data?.resources ?? [];

  const [cooldown, setCooldown] = useState("");
  const [miningXp, setMiningXp] = useState("");
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!config.data) return;
    setCooldown(String(config.data.cooldownSeconds));
    setMiningXp(String(config.data.miningXp));
    const next: Record<string, string> = {};
    for (const resource of config.data.resources) {
      next[resource.id] = String(config.data.weights[resource.id] ?? 0);
    }
    setWeights(next);
  }, [config.data]);

  function review() {
    const cooldownRaw = cooldown.trim();
    const xpRaw = miningXp.trim();
    const cooldownSeconds = Number(cooldownRaw);
    const xp = Number(xpRaw);
    if (cooldownRaw === "" || !Number.isInteger(cooldownSeconds) || cooldownSeconds < 1) {
      setError("Cooldown must be a whole number of at least 1 second.");
      return;
    }
    if (xpRaw === "" || !Number.isInteger(xp) || xp < 0) {
      setError("Mining XP must be a non-negative whole number.");
      return;
    }
    let total = 0;
    let included = 0;
    for (const resource of resourceRows) {
      const raw = weights[resource.id] ?? "0";
      const value = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(value) || value < 0) {
        setError(`Weight for ${resource.name} must be zero or more.`);
        return;
      }
      if (value > 0) {
        total += value;
        included += 1;
      }
    }
    if (total <= 0) {
      setError("At least one resource weight must be above zero.");
      return;
    }
    if (included > MAX_MINING_WEIGHTS) {
      setError(`You can add at most ${MAX_MINING_WEIGHTS} resources to mining.`);
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function save() {
    const parsedWeights: Record<string, number> = {};
    for (const resource of resourceRows) {
      const value = Number(weights[resource.id] ?? 0);
      if (Number.isFinite(value) && value > 0) parsedWeights[resource.id] = value;
    }
    try {
      await update.mutateAsync({
        cooldownSeconds: Number(cooldown),
        miningXp: Number(miningXp),
        weights: parsedWeights,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Mining configuration saved.");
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
        title="Mining"
        description="Mining cooldown, XP and resource weights. Changes apply to the Discord bot too."
      />

      <Panel title="Mining configuration">
        {config.isLoading ? <LoadingBlock rows={4} /> : null}
        {config.isError ? (
          <ErrorBlock message={adminErrorText(config.error)} onRetry={() => config.refetch()} />
        ) : null}
        {config.data ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                id="mining-cooldown"
                label="Cooldown (seconds)"
                type="number"
                min={1}
                step={1}
                disabled={!canWrite}
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
              />
              <Field
                id="mining-xp"
                label="XP per mining operation"
                type="number"
                min={0}
                step={1}
                disabled={!canWrite}
                value={miningXp}
                onChange={(event) => setMiningXp(event.target.value)}
              />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Mining resources</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Set a weight above zero to include a resource in mining. Resources with weight 0 are
                not mined, even if they use the Resource category for another system. Higher weight
                means a higher chance.
              </p>
              {resourceRows.length === 0 ? (
                <EmptyBlock>No Resource item exists yet. Create one on the Items page first.</EmptyBlock>
              ) : null}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {resourceRows.map((resource) => {
                  const value = Number(weights[resource.id] ?? "0");
                  const included = Number.isFinite(value) && value > 0;
                  return (
                    <div key={resource.id} className="rounded-lg border p-3">
                      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{resource.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {resource.id}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={rarityTone(resource.rarity)}>
                          {titleCase(resource.rarity)}
                        </Badge>
                        {included ? <Badge tone="good">In mining</Badge> : null}
                        {!resource.isActive ? <Badge tone="bad">Disabled</Badge> : null}
                      </div>
                      <div className="mt-2">
                        <Field
                          id={`weight-${resource.id}`}
                          label="Weight"
                          type="number"
                          min={0}
                          step={1}
                          disabled={!canWrite}
                          value={weights[resource.id] ?? "0"}
                          onChange={(event) =>
                            setWeights((current) => ({
                              ...current,
                              [resource.id]: event.target.value,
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
              id="mining-reason"
              label="Reason (recorded in the audit log)"
              disabled={!canWrite}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            {canWrite ? (
              <div>
                <Button type="button" size="sm" onClick={review}>
                  Save mining configuration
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
        title="Confirm mining configuration"
        message={`Save cooldown ${cooldown}s, ${miningXp} XP per mine and new resource weights? This is audited.`}
        confirmLabel="Save configuration"
        pending={update.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void save();
        }}
      />

      {statistics.isLoading ? <LoadingBlock rows={3} /> : null}
      {statistics.isError ? (
        <ErrorBlock message={adminErrorText(statistics.error)} onRetry={() => statistics.refetch()} />
      ) : null}
      {statistics.data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <StatCard
              label="Total mining operations"
              value={formatNumber(statistics.data.totalOperations)}
              icon={<Pickaxe className="size-4" />}
            />
            <StatCard
              label="Total items collected"
              value={formatNumber(statistics.data.totalItemsCollected)}
              tone="good"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel title="Resource distribution">
              <HorizontalBars
                title="Resources mined"
                data={statistics.data.resources.map((row) => ({
                  label: row.name,
                  value: row.quantity,
                  hint: `${row.operations} ops`,
                }))}
              />
            </Panel>
            <Panel title="Recent mining operations">
              {statistics.data.recent.length === 0 ? (
                <EmptyBlock>No mining operation yet.</EmptyBlock>
              ) : (
                <Table headers={["When", "Resource", "Quantity", "XP"]}>
                  {statistics.data.recent.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="px-3 py-2 font-medium">{row.itemName}</td>
                      <td className="px-3 py-2 tabular-nums">{row.quantity}</td>
                      <td className="px-3 py-2 tabular-nums">+{row.xp}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}

import {
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  Landmark,
  PiggyBank,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { TransactionListQueryInput } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { SelectField, TextAreaField, ToggleField } from "@/components/admin/form-controls";
import { BarChart } from "@/components/admin/charts";
import {
  Badge,
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  Panel,
  StatCard,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useEconomyConfig,
  useEconomyOverview,
  useEconomyStatistics,
  useEconomyTransactions,
  useUpdateEconomyConfig,
} from "@/features/admin/hooks/useEconomy";
import { formatDate, formatDay, formatMoney, formatNumber } from "@/lib/format";

const TX_TYPES = ["REGISTRATION", "SELL", "PURCHASE", "ADMIN_ADJUSTMENT"] as const;

export function EconomySection() {
  const canWrite = useCanWrite();
  const overview = useEconomyOverview();
  const statistics = useEconomyStatistics();
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);

  const txQuery: TransactionListQueryInput = {
    ...(type ? { type: type as TransactionListQueryInput["type"] } : {}),
    page,
    pageSize: 20,
  };
  const transactions = useEconomyTransactions(txQuery);

  const data = overview.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Economy"
        description="Money supply, flow and transactions from the live database."
      />

      {overview.isLoading ? <LoadingBlock rows={4} /> : null}
      {overview.isError ? (
        <ErrorBlock message={adminErrorText(overview.error)} onRetry={() => overview.refetch()} />
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total money supply"
              value={formatMoney(data.totalMoneySupply)}
              hint="Sum of all player balances"
              icon={<Landmark className="size-4" />}
            />
            <StatCard
              label="Money generated"
              value={formatMoney(data.moneyGenerated)}
              hint="Sum of all positive transactions"
              tone="good"
              icon={<ArrowUpRight className="size-4" />}
            />
            <StatCard
              label="Money removed"
              value={formatMoney(data.moneyRemoved)}
              hint="Sum of all negative transactions"
              tone="warn"
              icon={<ArrowDownRight className="size-4" />}
            />
            <StatCard
              label="Total player wealth"
              value={formatMoney(data.totalPlayerWealth)}
              icon={<Wallet className="size-4" />}
            />
            <StatCard
              label="Average player balance"
              value={formatMoney(data.averageBalance)}
              icon={<PiggyBank className="size-4" />}
            />
            <StatCard
              label="Highest player balance"
              value={formatMoney(data.highestBalance)}
              icon={<CircleDollarSign className="size-4" />}
            />
          </div>

          <EconomyConfigPanel canWrite={canWrite} />

          <Panel title="Economic trend" description="Transaction volume per day, last 14 days">
            {statistics.isLoading ? <LoadingBlock rows={3} /> : null}
            {statistics.isError ? (
              <ErrorBlock message={adminErrorText(statistics.error)} onRetry={() => statistics.refetch()} />
            ) : null}
            {statistics.data ? (
              <BarChart
                title="Transaction volume per day"
                accentClass="bg-emerald-400/70"
                data={statistics.data.daily.map((row) => ({
                  label: formatDay(row.date),
                  value: row.volume,
                }))}
              />
            ) : null}
          </Panel>
        </>
      ) : null}

      <Panel title="Transactions" description="Every money movement is recorded">
        <div className="mb-3 max-w-xs">
          <SelectField
            id="economy-type"
            label="Filter by type"
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All types</option>
            {TX_TYPES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </SelectField>
        </div>
        {transactions.isLoading ? <LoadingBlock rows={6} /> : null}
        {transactions.isError ? (
          <ErrorBlock message={adminErrorText(transactions.error)} onRetry={() => transactions.refetch()} />
        ) : null}
        {transactions.data && transactions.data.items.length === 0 ? (
          <EmptyBlock>No transaction matches this filter.</EmptyBlock>
        ) : null}
        {transactions.data && transactions.data.items.length > 0 ? (
          <>
            <Table headers={["When", "Player", "Type", "Amount", "Balance after", "Description"]}>
              {transactions.data.items.map((tx) => (
                <tr key={tx.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {formatDate(tx.createdAt)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{tx.playerUsername ?? tx.playerDiscordId ?? "—"}</div>
                    <div className="font-mono text-xs text-muted-foreground">{tx.playerId}</div>
                  </td>
                  <td className="px-3 py-2">
                    <Badge>{tx.type}</Badge>
                  </td>
                  <td
                    className={
                      tx.amount >= 0
                        ? "px-3 py-2 tabular-nums text-emerald-300"
                        : "px-3 py-2 tabular-nums text-rose-300"
                    }
                  >
                    {tx.amount >= 0 ? "+" : ""}
                    {formatMoney(tx.amount)}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{formatMoney(tx.balanceAfter)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{tx.description}</td>
                </tr>
              ))}
            </Table>
            <div className="mt-3">
              <Pagination
                page={transactions.data.page}
                totalPages={transactions.data.totalPages}
                total={transactions.data.total}
                onPage={setPage}
              />
            </div>
          </>
        ) : null}
      </Panel>
    </div>
  );
}

function EconomyConfigPanel({ canWrite }: { canWrite: boolean }) {
  const config = useEconomyConfig();
  const update = useUpdateEconomyConfig();
  const [startingMoney, setStartingMoney] = useState("");
  const [sellMultiplier, setSellMultiplier] = useState("");
  const [shopEnabled, setShopEnabled] = useState(true);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!config.data) return;
    setStartingMoney(String(config.data.startingMoney));
    setSellMultiplier(String(config.data.sellMultiplier));
    setShopEnabled(config.data.shopEnabled);
  }, [config.data]);

  function review() {
    const startRaw = startingMoney.trim();
    const start = Number(startRaw);
    const multiplierRaw = sellMultiplier.trim();
    const multiplier = Number(multiplierRaw);
    if (startRaw === "" || !Number.isInteger(start) || start < 0) {
      setError("Starting money must be a non-negative whole number.");
      return;
    }
    if (
      multiplierRaw === "" ||
      !Number.isFinite(multiplier) ||
      multiplier < 0.01 ||
      multiplier > 100
    ) {
      setError("Sell multiplier must be between 0.01 and 100.");
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function save() {
    try {
      await update.mutateAsync({
        startingMoney: Number(startingMoney),
        sellMultiplier: Number(sellMultiplier),
        shopEnabled,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Economy configuration saved.");
      setConfirm(false);
      setReason("");
    } catch (caught) {
      setConfirm(false);
      toast.error(adminErrorText(caught));
    }
  }

  return (
    <Panel
      title="Economic parameters"
      description="New players get the starting money; sales use the multiplier."
    >
      {config.isLoading ? <LoadingBlock rows={3} /> : null}
      {config.isError ? (
        <ErrorBlock message={adminErrorText(config.error)} onRetry={() => config.refetch()} />
      ) : null}
      {config.data ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            id="economy-starting-money"
            label="Starting money"
            type="number"
            min={0}
            step={1}
            disabled={!canWrite}
            value={startingMoney}
            onChange={(event) => setStartingMoney(event.target.value)}
          />
          <Field
            id="economy-sell-multiplier"
            label="Sell multiplier"
            type="number"
            min={0.01}
            step={0.01}
            disabled={!canWrite}
            value={sellMultiplier}
            onChange={(event) => setSellMultiplier(event.target.value)}
          />
          <div className="flex items-end pb-2">
            <ToggleField
              id="economy-shop-enabled"
              label="Shop enabled"
              hint="Players can buy pickaxes in the shop."
              disabled={!canWrite}
              checked={shopEnabled}
              onChange={(event) => setShopEnabled(event.target.checked)}
            />
          </div>
          <TextAreaField
            id="economy-reason"
            label="Reason (recorded in the audit log)"
            disabled={!canWrite}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {error ? <p className="text-sm text-destructive sm:col-span-2 xl:col-span-4">{error}</p> : null}
          {canWrite ? (
            <div className="sm:col-span-2 xl:col-span-4">
              <Button type="button" size="sm" onClick={review}>
                Save economy configuration
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-4">
              Your role can view the configuration but not change it.
            </p>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        title="Confirm economy configuration"
        message={`Save starting money ${formatMoney(Number(startingMoney || 0))}, sell multiplier ${sellMultiplier}, shop ${shopEnabled ? "open" : "closed"}? This is audited.`}
        confirmLabel="Save configuration"
        pending={update.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void save();
        }}
      />
    </Panel>
  );
}

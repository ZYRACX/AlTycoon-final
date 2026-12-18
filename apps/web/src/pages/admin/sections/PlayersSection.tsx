import { ArrowLeft, Ban, Coins, PackagePlus, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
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
  StatCard,
  Table,
} from "@/components/admin/primitives";
import { SelectField, TextAreaField } from "@/components/admin/form-controls";
import { adminErrorText } from "@/features/admin/errors";
import { useItems } from "@/features/admin/hooks/useItems";
import {
  useAdjustBalance,
  useChangePlayerItems,
  usePlayerDetail,
  usePlayerActivity,
  usePlayers,
  useUpdatePlayer,
} from "@/features/admin/hooks/usePlayers";
import { useCanWrite, useIsModeratorOrAbove } from "@/features/admin/hooks/useCanWrite";
import { formatDate, formatMoney, formatMultiplier, formatNumber } from "@/lib/format";
import type { PlayerListQueryInput } from "@tycoon/shared";

function errorToast(error: unknown) {
  toast.error(adminErrorText(error) || "Something went wrong.");
}

export function PlayersSection() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");
  const [sortBy, setSortBy] = useState<PlayerListQueryInput["sortBy"]>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const listQuery = useMemo<PlayerListQueryInput>(() => {
    const out: PlayerListQueryInput = {
      sortBy,
      sortDir,
      page,
      pageSize: 20,
    };
    if (query.trim()) out.query = query.trim();
    const parsedLevel = Number(level);
    if (level.trim() && Number.isInteger(parsedLevel) && parsedLevel >= 1) out.level = parsedLevel;
    if (registeredFrom) out.registeredFrom = new Date(`${registeredFrom}T00:00:00.000Z`).toISOString();
    if (registeredTo) out.registeredTo = new Date(`${registeredTo}T23:59:59.999Z`).toISOString();
    return out;
  }, [query, level, registeredFrom, registeredTo, sortBy, sortDir, page]);

  const players = usePlayers(listQuery);

  if (selectedId) {
    return <PlayerDetailView playerId={selectedId} onBack={() => setSelectedId(null)} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Players"
        description="Search and inspect global player accounts. Changes are audited."
      />

      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field
            id="players-search"
            label="Search"
            placeholder="Discord ID or username"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
          <Field
            id="players-level"
            label="Level"
            type="number"
            min={1}
            placeholder="Any"
            value={level}
            onChange={(event) => {
              setLevel(event.target.value);
              setPage(1);
            }}
          />
          <Field
            id="players-from"
            label="Registered from"
            type="date"
            value={registeredFrom}
            onChange={(event) => {
              setRegisteredFrom(event.target.value);
              setPage(1);
            }}
          />
          <Field
            id="players-to"
            label="Registered to"
            type="date"
            value={registeredTo}
            onChange={(event) => {
              setRegisteredTo(event.target.value);
              setPage(1);
            }}
          />
          <SelectField
            id="players-sort"
            label="Sort by"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as PlayerListQueryInput["sortBy"]);
              setPage(1);
            }}
          >
            <option value="createdAt">Registration date</option>
            <option value="balance">Balance</option>
            <option value="xp">XP</option>
            <option value="level">Level</option>
            <option value="lastActiveAt">Last activity</option>
          </SelectField>
          <SelectField
            id="players-dir"
            label="Direction"
            value={sortDir}
            onChange={(event) => {
              setSortDir(event.target.value as "asc" | "desc");
              setPage(1);
            }}
          >
            <option value="desc">Newest / highest first</option>
            <option value="asc">Oldest / lowest first</option>
          </SelectField>
        </div>
      </Panel>

      <Panel title="Player accounts" description={`${players.data?.total ?? 0} players match`}>
        {players.isLoading ? <LoadingBlock rows={6} /> : null}
        {players.isError ? (
          <ErrorBlock message={adminErrorText(players.error)} onRetry={() => players.refetch()} />
        ) : null}
        {players.data && players.data.items.length === 0 ? (
          <EmptyBlock>No player matches these filters.</EmptyBlock>
        ) : null}
        {players.data && players.data.items.length > 0 ? (
          <>
            <Table headers={["Player", "Discord ID", "Level", "XP", "Balance", "Last active", "Status"]}>
              {players.data.items.map((player) => (
                <tr
                  key={player.id}
                  className="cursor-pointer hover:bg-muted/40"
                  onClick={() => setSelectedId(player.id)}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left font-medium text-emerald-300 hover:underline"
                      onClick={() => setSelectedId(player.id)}
                    >
                      {player.username ?? (player.displayName || "Miner")}
                    </button>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {player.discordId}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{player.level}</td>
                  <td className="px-3 py-2 tabular-nums">{formatNumber(player.xp)}</td>
                  <td className="px-3 py-2 tabular-nums">{formatMoney(player.money)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {formatDate(player.lastActiveAt)}
                  </td>
                  <td className="px-3 py-2">
                    {player.bannedAt ? <Badge tone="bad">Restricted</Badge> : <Badge tone="good">Active</Badge>}
                  </td>
                </tr>
              ))}
            </Table>
            <div className="mt-3">
              <Pagination
                page={players.data.page}
                totalPages={players.data.totalPages}
                total={players.data.total}
                onPage={setPage}
              />
            </div>
          </>
        ) : null}
      </Panel>
    </div>
  );
}

function PlayerDetailView({ playerId, onBack }: { playerId: string; onBack: () => void }) {
  const detail = usePlayerDetail(playerId);
  const [activityPage, setActivityPage] = useState(1);
  const [activityAction, setActivityAction] = useState<"" | "MINING" | "EXPLORATION">("");
  const activity = usePlayerActivity(playerId, { page: activityPage, pageSize: 25, ...(activityAction ? { action: activityAction } : {}) });
  const canWrite = useCanWrite();
  const isModerator = useIsModeratorOrAbove();
  const items = useItems({ page: 1, pageSize: 100, sortBy: "name", sortDir: "asc" });
  const updatePlayer = useUpdatePlayer(playerId);
  const adjustBalance = useAdjustBalance(playerId);
  const changeItems = useChangePlayerItems(playerId);

  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceReason, setBalanceReason] = useState("");
  const [balanceError, setBalanceError] = useState("");

  const [itemsOpen, setItemsOpen] = useState(false);
  const [itemId, setItemId] = useState("");
  const [itemQty, setItemQty] = useState("");
  const [itemReason, setItemReason] = useState("");
  const [itemError, setItemError] = useState("");

  const [restrictOpen, setRestrictOpen] = useState(false);
  const [restrictReason, setRestrictReason] = useState("");
  const [restrictError, setRestrictError] = useState("");

  const [confirm, setConfirm] = useState<null | "balance" | "items" | "restrict" | "unrestrict">(null);

  const data = detail.data;
  const player = data?.player;

  async function runBalance() {
    const amount = Number(balanceAmount);
    if (!Number.isInteger(amount) || amount === 0) {
      setBalanceError("Enter a whole number that is not zero.");
      return;
    }
    if (!balanceReason.trim()) {
      setBalanceError("A reason is required.");
      return;
    }
    await adjustBalance.mutateAsync({ amount, reason: balanceReason.trim() });
    toast.success("Balance adjusted and audited.");
    setConfirm(null);
    setBalanceOpen(false);
    setBalanceAmount("");
    setBalanceReason("");
  }

  async function runItems() {
    if (!itemId) {
      setItemError("Pick an item.");
      return;
    }
    const quantity = Number(itemQty);
    if (!Number.isInteger(quantity) || quantity === 0) {
      setItemError("Enter a non-zero whole quantity. Positive grants, negative removes.");
      return;
    }
    if (!itemReason.trim()) {
      setItemError("A reason is required.");
      return;
    }
    await changeItems.mutateAsync({ itemId, quantity, reason: itemReason.trim() });
    toast.success("Inventory updated and audited.");
    setConfirm(null);
    setItemsOpen(false);
    setItemId("");
    setItemQty("");
    setItemReason("");
  }

  async function runRestrict(banned: boolean) {
    if (banned && !restrictReason.trim()) {
      setRestrictError("A reason is required.");
      return;
    }
    await updatePlayer.mutateAsync({
      banned,
      ...(restrictReason.trim() ? { reason: restrictReason.trim() } : {}),
    });
    toast.success(banned ? "Player restricted." : "Restriction removed.");
    setConfirm(null);
    setRestrictOpen(false);
    setRestrictReason("");
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft /> Back to players
        </Button>
        <h1 className="text-xl font-semibold">
          {player ? (player.username ?? (player.displayName || "Miner")) : "Player details"}
        </h1>
      </div>

      {detail.isLoading ? <LoadingBlock rows={6} /> : null}
      {detail.isError ? (
        <ErrorBlock message={adminErrorText(detail.error)} onRetry={() => detail.refetch()} />
      ) : null}

      {data && player ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Balance" value={formatMoney(player.money)} icon={<Coins className="size-4" />} />
            <StatCard label="Level" value={String(player.level)} hint={`${player.xp}/${player.xpToNext} XP`} />
            <StatCard
              label="Mining operations"
              value={formatNumber(player.stats.totalMined)}
              hint={`${formatNumber(player.stats.totalItemsCollected)} items collected`}
            />
            <StatCard
              label="Money earned"
              value={formatMoney(player.stats.totalMoneyEarned)}
              hint={`Spent ${formatMoney(player.stats.totalMoneySpent)}`}
            />
          </div>

          <Panel
            title="Account actions"
            description="Every change goes through the backend and writes an audit log."
            actions={
              <>
                {canWrite ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBalanceError("");
                        setBalanceOpen(true);
                      }}
                    >
                      <Coins /> Adjust balance
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setItemError("");
                        setItemsOpen(true);
                      }}
                    >
                      <PackagePlus /> Grant / remove items
                    </Button>
                  </>
                ) : null}
                {isModerator ? (
                  player.bannedAt ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirm("unrestrict")}
                    >
                      <ShieldCheck /> Remove restriction
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setRestrictError("");
                        setRestrictOpen(true);
                      }}
                    >
                      <Ban /> Restrict player
                    </Button>
                  )
                ) : null}
              </>
            }
          >
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Discord ID</p>
                <p className="font-mono">{player.discordId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Username</p>
                <p>{player.username ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Display name</p>
                <p>{player.displayName || "—"}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Registered</p>
                <p>{formatDate(player.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Last activity</p>
                <p>{formatDate(player.lastActiveAt)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Pickaxe</p>
                <p>
                  {player.currentEquipment
                    ? `${player.currentEquipment.name} (${formatMultiplier(player.currentEquipment.miningMultiplier)})`
                    : "None"}
                </p>
              </div>
            </div>
            {player.bannedAt ? (
              <div className="mt-4">
                <Badge tone="bad">Restricted</Badge>{" "}
                <span className="text-sm text-muted-foreground">
                  since {formatDate(player.bannedAt)}
                  {player.banReason ? ` — ${player.banReason}` : ""}
                </span>
              </div>
            ) : null}
          </Panel>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Panel title="Inventory" description={`${data.inventory.totalQuantity}/${data.inventory.capacity} capacity`}>
              {data.inventory.entries.length === 0 ? (
                <EmptyBlock>This player has no items.</EmptyBlock>
              ) : (
                <Table headers={["Item", "Quantity", "Sell price"]}>
                  {data.inventory.entries.map((entry) => (
                    <tr key={entry.itemId}>
                      <td className="px-3 py-2 font-medium">
                        {entry.name} <span className="font-mono text-xs text-muted-foreground">{entry.itemId}</span>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(entry.quantity)}</td>
                      <td className="px-3 py-2 tabular-nums">{formatMoney(entry.sellPrice)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>

            <Panel title="Equipment">
              {data.equipment.length === 0 ? (
                <EmptyBlock>No equipment owned.</EmptyBlock>
              ) : (
                <Table headers={["Pickaxe", "Multiplier", "Acquired", "State"]}>
                  {data.equipment.map((row) => (
                    <tr key={row.equipment.id}>
                      <td className="px-3 py-2 font-medium">{row.equipment.name}</td>
                      <td className="px-3 py-2">{formatMultiplier(row.equipment.miningMultiplier)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{formatDate(row.acquiredAt)}</td>
                      <td className="px-3 py-2">
                        {row.equipped ? <Badge tone="good">Equipped</Badge> : <Badge>Owned</Badge>}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>

          <Panel title="Transaction history" description="Latest 25 transactions">
            {data.transactions.length === 0 ? (
              <EmptyBlock>No transactions yet.</EmptyBlock>
            ) : (
              <Table headers={["When", "Type", "Amount", "Balance after", "Description"]}>
                {data.transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatDate(tx.createdAt)}</td>
                    <td className="px-3 py-2"><Badge>{tx.type}</Badge></td>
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
            )}
          </Panel>

          <Panel title="Mining and exploration log" description={`${formatNumber(data.activity.summary.miningActions)} mining · ${formatNumber(data.activity.summary.explorationActions)} exploration · ${formatNumber(data.activity.summary.itemsCollected)} items · ${formatNumber(data.activity.summary.xpEarned)} XP` }>
            {data.activity.summary.byItem.length ? (
              <div className="mb-4 flex flex-wrap gap-2">{data.activity.summary.byItem.map((item) => <Badge key={item.itemId}>{item.itemName}: {formatNumber(item.quantity)} ({formatNumber(item.actions)} actions)</Badge>)}</div>
            ) : null}
            <div className="mb-3 flex gap-2">
              <Button size="sm" variant={activityAction === "" ? "default" : "outline"} onClick={() => { setActivityAction(""); setActivityPage(1); }}>All</Button>
              <Button size="sm" variant={activityAction === "MINING" ? "default" : "outline"} onClick={() => { setActivityAction("MINING"); setActivityPage(1); }}>Mining</Button>
              <Button size="sm" variant={activityAction === "EXPLORATION" ? "default" : "outline"} onClick={() => { setActivityAction("EXPLORATION"); setActivityPage(1); }}>Exploration</Button>
            </div>
            {activity.isLoading ? <LoadingBlock rows={4} /> : activity.isError ? <ErrorBlock message={adminErrorText(activity.error)} onRetry={() => activity.refetch()} /> : !activity.data?.items.length ? (
              <EmptyBlock>No mining or exploration activity yet.</EmptyBlock>
            ) : (
              <>
              <Table headers={["When", "Action", "Items found", "XP"]}>
                {activity.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatDate(entry.createdAt)}</td>
                    <td className="px-3 py-2"><Badge>{entry.action}</Badge></td>
                    <td className="px-3 py-2 font-medium">{entry.items.map((item) => `${item.itemName} ×${formatNumber(item.quantity)}`).join(", ")}</td>
                    <td className="px-3 py-2 tabular-nums">+{entry.xp}</td>
                  </tr>
                ))}
              </Table>
              <div className="mt-3"><Pagination page={activity.data.page} totalPages={activity.data.totalPages} total={activity.data.total} onPage={setActivityPage} /></div>
              </>
            )}
          </Panel>

          <Modal
            open={balanceOpen && confirm !== "balance"}
            title="Adjust balance"
            onClose={() => {
              setBalanceOpen(false);
              setBalanceError("");
            }}
            footer={
              <>
                <Button type="button" variant="outline" onClick={() => setBalanceOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const amount = Number(balanceAmount);
                    if (!Number.isInteger(amount) || amount === 0) {
                      setBalanceError("Enter a whole number that is not zero.");
                      return;
                    }
                    if (!balanceReason.trim()) {
                      setBalanceError("A reason is required.");
                      return;
                    }
                    setBalanceError("");
                    setConfirm("balance");
                  }}
                >
                  Review adjustment
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              <Field
                id="adjust-amount"
                label="Amount (negative removes money)"
                type="number"
                step={1}
                value={balanceAmount}
                onChange={(event) => setBalanceAmount(event.target.value)}
              />
              <TextAreaField
                id="adjust-reason"
                label="Reason"
                value={balanceReason}
                onChange={(event) => setBalanceReason(event.target.value)}
              />
              {balanceOpen ? (
                <p className="text-xs text-muted-foreground">
                  Current balance: {formatMoney(player.money)}. Negative changes that would go below zero are refused.
                </p>
              ) : null}
              {balanceError ? <p className="text-sm text-destructive">{balanceError}</p> : null}
            </div>
          </Modal>

          <ConfirmDialog
            open={confirm === "balance"}
            title="Confirm balance adjustment"
            message={`Set the new balance to ${formatMoney(player.money + Number(balanceAmount || 0))} for ${player.username ?? player.discordId}? Reason: ${balanceReason}`}
            confirmLabel="Apply adjustment"
            pending={adjustBalance.isPending}
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void runBalance().catch((error: unknown) => {
                setConfirm(null);
                errorToast(error);
              });
            }}
          />

          <Modal
            open={itemsOpen && confirm !== "items"}
            title="Grant or remove items"
            onClose={() => {
              setItemsOpen(false);
              setItemError("");
            }}
            footer={
              <>
                <Button type="button" variant="outline" onClick={() => setItemsOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (!itemId) {
                      setItemError("Pick an item.");
                      return;
                    }
                    const quantity = Number(itemQty);
                    if (!Number.isInteger(quantity) || quantity === 0) {
                      setItemError("Enter a non-zero whole quantity.");
                      return;
                    }
                    if (!itemReason.trim()) {
                      setItemError("A reason is required.");
                      return;
                    }
                    setItemError("");
                    setConfirm("items");
                  }}
                >
                  Review change
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              <SelectField
                id="change-item"
                label="Item"
                value={itemId}
                onChange={(event) => setItemId(event.target.value)}
              >
                <option value="">Choose an item</option>
                {(items.data?.items ?? []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.id}){item.isActive ? "" : " — disabled"}
                  </option>
                ))}
              </SelectField>
              <Field
                id="change-quantity"
                label="Quantity (positive grants, negative removes)"
                type="number"
                step={1}
                value={itemQty}
                onChange={(event) => setItemQty(event.target.value)}
              />
              <TextAreaField
                id="change-reason"
                label="Reason"
                value={itemReason}
                onChange={(event) => setItemReason(event.target.value)}
              />
              {itemError ? <p className="text-sm text-destructive">{itemError}</p> : null}
            </div>
          </Modal>

          <ConfirmDialog
            open={confirm === "items"}
            title={Number(itemQty) > 0 ? "Confirm item grant" : "Confirm item removal"}
            message={`${Number(itemQty) > 0 ? "Grant" : "Remove"} ${Math.abs(Number(itemQty || 0))}x ${itemId} for ${player.username ?? player.discordId}? Reason: ${itemReason}`}
            confirmLabel="Apply change"
            pending={changeItems.isPending}
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void runItems().catch((error: unknown) => {
                setConfirm(null);
                errorToast(error);
              });
            }}
          />

          <Modal
            open={restrictOpen && confirm !== "restrict"}
            title="Restrict player"
            onClose={() => {
              setRestrictOpen(false);
              setRestrictError("");
            }}
            footer={
              <>
                <Button type="button" variant="outline" onClick={() => setRestrictOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    if (!restrictReason.trim()) {
                      setRestrictError("A reason is required.");
                      return;
                    }
                    setRestrictError("");
                    setConfirm("restrict");
                  }}
                >
                  Review restriction
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                A restricted player cannot use game commands in Discord.
              </p>
              <TextAreaField
                id="restrict-reason"
                label="Reason"
                value={restrictReason}
                onChange={(event) => setRestrictReason(event.target.value)}
              />
              {restrictError ? <p className="text-sm text-destructive">{restrictError}</p> : null}
            </div>
          </Modal>

          <ConfirmDialog
            open={confirm === "restrict"}
            title="Confirm player restriction"
            message={`Restrict ${player.username ?? player.discordId}? Reason: ${restrictReason}`}
            confirmLabel="Restrict player"
            destructive
            pending={updatePlayer.isPending}
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void runRestrict(true).catch((error: unknown) => {
                setConfirm(null);
                errorToast(error);
              });
            }}
          />

          <ConfirmDialog
            open={confirm === "unrestrict"}
            title="Remove restriction"
            message={`Allow ${player.username ?? player.discordId} to use game commands again?`}
            confirmLabel="Remove restriction"
            pending={updatePlayer.isPending}
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              void runRestrict(false).catch((error: unknown) => {
                setConfirm(null);
                errorToast(error);
              });
            }}
          />
        </>
      ) : null}
    </div>
  );
}

import { ArrowLeft, Eye, PackagePlus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { SelectField, TextAreaField } from "@/components/admin/form-controls";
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
import { useItems } from "@/features/admin/hooks/useItems";
import { usePlayers } from "@/features/admin/hooks/usePlayers";
import {
  useChangeItems,
  useInventory,
  useInventoryHistory,
} from "@/features/admin/hooks/useInventory";
import { formatDate, formatNumber, rarityTone, titleCase } from "@/lib/format";

export function InventorySection({
  playerId,
  onViewPlayer,
  onBackToInventory,
}: {
  playerId: string | null;
  onViewPlayer: (playerId: string) => void;
  onBackToInventory: () => void;
}) {
  const canWrite = useCanWrite();
  const [tab, setTab] = useState<"inventory" | "history">("inventory");
  const [search, setSearch] = useState("");
  const [playerSearch, setPlayerSearch] = useState("");
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);

  const query = useMemo(
    () => ({
      ...(playerId ? { playerId } : search.trim() ? { query: search.trim() } : {}),
      page,
      pageSize: playerId ? 100 : 20,
    }),
    [search, page, playerId],
  );
  const inventory = useInventory(query);
  const playerResults = usePlayers({
    ...(playerSearch.trim() ? { query: playerSearch.trim() } : {}),
    sortBy: "createdAt",
    sortDir: "desc",
    page: 1,
    pageSize: 10,
  });
  const selectedPlayer = usePlayers({
    ...(playerId ? { query: playerId } : {}),
    sortBy: "createdAt",
    sortDir: "desc",
    page: 1,
    pageSize: 10,
  });
  const history = useInventoryHistory({ page: historyPage, pageSize: 20 });

  if (playerId) {
    const rows = inventory.data?.items ?? [];
    const player = rows[0] ?? selectedPlayer.data?.items.find((entry) => entry.id === playerId);
    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          title={player?.username ?? player?.discordId ?? "Player inventory"}
          description={player ? `Inventory for ${player.username ?? player.discordId}` : "Player inventory"}
          actions={
            <Button type="button" variant="outline" size="sm" onClick={onBackToInventory}>
              <ArrowLeft /> Back to inventories
            </Button>
          }
        />
        <Panel
          title="Items"
          description={`${inventory.data?.total ?? 0} ${(inventory.data?.total ?? 0) === 1 ? "stack" : "stacks"}`}
        >
          {inventory.isLoading || selectedPlayer.isLoading ? <LoadingBlock rows={5} /> : null}
          {inventory.isError ? (
            <ErrorBlock message={adminErrorText(inventory.error)} onRetry={() => inventory.refetch()} />
          ) : null}
          {inventory.data && !selectedPlayer.isError && !player ? (
            <EmptyBlock>Player not found.</EmptyBlock>
          ) : null}
          {inventory.data && player && rows.length === 0 ? <EmptyBlock>This player has no inventory items.</EmptyBlock> : null}
          {rows.length > 0 ? (
            <>
              <Table headers={["Item", "Category", "Rarity", "Quantity", "Updated"]}>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{row.itemName}</div>
                      <div className="font-mono text-xs text-muted-foreground">{row.itemId}</div>
                    </td>
                    <td className="px-3 py-2">{titleCase(row.category)}</td>
                    <td className="px-3 py-2"><Badge tone={rarityTone(row.rarity)}>{titleCase(row.rarity)}</Badge></td>
                    <td className="px-3 py-2 tabular-nums">{formatNumber(row.quantity)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{formatDate(row.updatedAt)}</td>
                  </tr>
                ))}
              </Table>
              {inventory.data && inventory.data.totalPages > 1 ? (
                <div className="mt-3">
                  <Pagination
                    page={inventory.data.page}
                    totalPages={inventory.data.totalPages}
                    total={inventory.data.total}
                    onPage={setPage}
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Inventory"
        description="Inspect player inventories and review every administrative item change."
        actions={
          canWrite ? (
            <Button type="button" size="sm" onClick={() => setDialogOpen(true)}>
              <PackagePlus /> Grant or remove item
            </Button>
          ) : null
        }
      />

      <div className="flex gap-1 rounded-lg border bg-card p-1 text-sm w-fit">
        <Button
          type="button"
          size="sm"
          variant={tab === "inventory" ? "secondary" : "ghost"}
          onClick={() => setTab("inventory")}
        >
          Inventories
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "history" ? "secondary" : "ghost"}
          onClick={() => setTab("history")}
        >
          Modification history
        </Button>
      </div>

      {tab === "inventory" ? (
        <>
          <Panel title="Find a player" description="Search by player ID, username, or Discord ID, then open their inventory.">
            <Field
              id="inventory-player-search"
              label="Player search"
              placeholder="Player ID, username, or Discord ID"
              value={playerSearch}
              onChange={(event) => setPlayerSearch(event.target.value)}
            />
            {playerSearch.trim() ? (
              <div className="mt-3 overflow-hidden rounded-lg border divide-y">
                {playerResults.isLoading ? <div className="p-3"><LoadingBlock rows={2} /></div> : null}
                {playerResults.isError ? <div className="p-3"><ErrorBlock message={adminErrorText(playerResults.error)} onRetry={() => playerResults.refetch()} /></div> : null}
                {playerResults.data?.items.map((player) => (
                  <div key={player.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{player.username ?? player.displayName}</div>
                      <div className="truncate font-mono text-xs text-muted-foreground">{player.id} · Discord {player.discordId}</div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => onViewPlayer(player.id)}>
                      <Eye /> View inventory
                    </Button>
                  </div>
                ))}
                {playerResults.data && playerResults.data.items.length === 0 ? (
                  <div className="p-3"><EmptyBlock>No players match this search.</EmptyBlock></div>
                ) : null}
              </div>
            ) : null}
          </Panel>
          <Panel>
            <Field
              id="inventory-search"
              label="Search"
              placeholder="Player, Discord ID, item ID or item name"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </Panel>
          <Panel title="Inventory rows" description={`${inventory.data?.total ?? 0} stacks in circulation`}>
            {inventory.isLoading ? <LoadingBlock rows={6} /> : null}
            {inventory.isError ? (
              <ErrorBlock message={adminErrorText(inventory.error)} onRetry={() => inventory.refetch()} />
            ) : null}
            {inventory.data && inventory.data.items.length === 0 ? (
              <EmptyBlock>No inventory matches these filters.</EmptyBlock>
            ) : null}
            {inventory.data && inventory.data.items.length > 0 ? (
              <>
                <Table headers={["Player", "Item", "Category", "Rarity", "Quantity", "Updated"]}>
                  {inventory.data.items.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2">
                        <div className="font-medium">{row.username ?? row.discordId}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {row.discordId} · {row.playerId}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{row.itemName}</div>
                        <div className="font-mono text-xs text-muted-foreground">{row.itemId}</div>
                      </td>
                      <td className="px-3 py-2">{titleCase(row.category)}</td>
                      <td className="px-3 py-2">
                        <Badge tone={rarityTone(row.rarity)}>{titleCase(row.rarity)}</Badge>
                      </td>
                      <td className="px-3 py-2 tabular-nums">{formatNumber(row.quantity)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(row.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </Table>
                <div className="mt-3">
                  <Pagination
                    page={inventory.data.page}
                    totalPages={inventory.data.totalPages}
                    total={inventory.data.total}
                    onPage={setPage}
                  />
                </div>
              </>
            ) : null}
          </Panel>
        </>
      ) : (
        <Panel title="Inventory modification history" description="Audit entries for grants and removals">
          {history.isLoading ? <LoadingBlock rows={6} /> : null}
          {history.isError ? (
            <ErrorBlock message={adminErrorText(history.error)} onRetry={() => history.refetch()} />
          ) : null}
          {history.data && history.data.items.length === 0 ? (
            <EmptyBlock>No inventory change has been recorded yet.</EmptyBlock>
          ) : null}
          {history.data && history.data.items.length > 0 ? (
            <>
              <Table headers={["When", "Admin", "Action", "Player", "Details", "Reason"]}>
                {history.data.items.map((row) => {
                  const meta = row.metadata ?? {};
                  return (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="px-3 py-2">{row.adminUsername}</td>
                      <td className="px-3 py-2">
                        <Badge tone={row.action === "ITEM_GRANT" ? "good" : "warn"}>{row.action}</Badge>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{row.targetId ?? "—"}</td>
                      <td className="px-3 py-2 text-xs">
                        {String(meta.itemName ?? meta.itemId ?? "—")} · qty {String(meta.quantity ?? "—")} ·{" "}
                        {String(meta.before ?? "?")} → {String(meta.after ?? "?")}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{row.reason ?? "—"}</td>
                    </tr>
                  );
                })}
              </Table>
              <div className="mt-3">
                <Pagination
                  page={history.data.page}
                  totalPages={history.data.totalPages}
                  total={history.data.total}
                  onPage={setHistoryPage}
                />
              </div>
            </>
          ) : null}
        </Panel>
      )}

      {dialogOpen ? <InventoryChangeModal onClose={() => setDialogOpen(false)} /> : null}
    </div>
  );
}

function InventoryChangeModal({ onClose }: { onClose: () => void }) {
  const change = useChangeItems();
  const items = useItems({ page: 1, pageSize: 100, sortBy: "name", sortDir: "asc" });
  const [playerId, setPlayerId] = useState("");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  function review() {
    if (!/^[0-9a-f-]{36}$/i.test(playerId.trim())) {
      setError("Enter the player UUID from the player detail page.");
      return;
    }
    if (!itemId) {
      setError("Pick an item.");
      return;
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty === 0) {
      setError("Enter a non-zero whole quantity.");
      return;
    }
    if (!reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function submit() {
    const qty = Number(quantity);
    try {
      await change.mutateAsync({
        playerId: playerId.trim(),
        input: { itemId, quantity: qty, reason: reason.trim() },
      });
      toast.success("Inventory updated and audited.");
      setConfirm(false);
      onClose();
    } catch (caught) {
      setConfirm(false);
      toast.error(adminErrorText(caught));
    }
  }

  return (
    <>
      <Modal
        open={!confirm}
        title="Grant or remove items"
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={review}>
              Review change
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field
            id="inventory-player-id"
            label="Player ID (UUID)"
            placeholder="From the player detail page"
            value={playerId}
            onChange={(event) => setPlayerId(event.target.value)}
          />
          <SelectField
            id="inventory-item"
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
            id="inventory-quantity"
            label="Quantity (positive grants, negative removes)"
            type="number"
            step={1}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
          <TextAreaField
            id="inventory-reason"
            label="Reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirm}
        title={Number(quantity) > 0 ? "Confirm item grant" : "Confirm item removal"}
        message={`${Number(quantity) > 0 ? "Grant" : "Remove"} ${Math.abs(Number(quantity || 0))}x ${itemId} for player ${playerId}? Reason: ${reason}`}
        confirmLabel="Apply change"
        pending={change.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void submit();
        }}
      />
    </>
  );
}

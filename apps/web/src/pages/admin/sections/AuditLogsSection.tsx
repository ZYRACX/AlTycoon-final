import { useMemo, useState } from "react";
import { AUDIT_ACTIONS, type AuditLogQueryInput } from "@tycoon/shared";
import { Field } from "@/components/field";
import { SelectField } from "@/components/admin/form-controls";
import {
  Badge,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  Panel,
  Table,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useAuditLogs } from "@/features/admin/hooks/useAudit";
import { formatDate } from "@/lib/format";

export function AuditLogsSection() {
  const [action, setAction] = useState("");
  const [targetId, setTargetId] = useState("");
  const [page, setPage] = useState(1);

  const query = useMemo<AuditLogQueryInput>(() => {
    const out: AuditLogQueryInput = { page, pageSize: 25 };
    if (action) out.action = action as AuditLogQueryInput["action"];
    if (targetId.trim()) out.targetId = targetId.trim();
    return out;
  }, [action, targetId, page]);

  const logs = useAuditLogs(query);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Activity logs"
        description="Append-only audit history of administrative changes."
      />

      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SelectField
            id="audit-action"
            label="Action"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </SelectField>
          <Field
            id="audit-target"
            label="Target ID"
            placeholder="Player ID or item ID"
            value={targetId}
            onChange={(event) => {
              setTargetId(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </Panel>

      <Panel title="Audit entries" description={`${logs.data?.total ?? 0} entries`}>
        {logs.isLoading ? <LoadingBlock rows={6} /> : null}
        {logs.isError ? (
          <ErrorBlock message={adminErrorText(logs.error)} onRetry={() => logs.refetch()} />
        ) : null}
        {logs.data && logs.data.items.length === 0 ? (
          <EmptyBlock>No audit entry matches these filters.</EmptyBlock>
        ) : null}
        {logs.data && logs.data.items.length > 0 ? (
          <>
            <Table headers={["When", "Admin", "Action", "Target", "Reason", "Details"]}>
              {logs.data.items.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    {formatDate(row.createdAt)}
                  </td>
                  <td className="px-3 py-2 font-medium">{row.adminUsername}</td>
                  <td className="px-3 py-2">
                    <Badge>{row.action}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-xs text-muted-foreground">{row.targetType ?? "—"}</div>
                    <div className="font-mono text-xs">{row.targetId ?? "—"}</div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.reason ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">
                    {row.metadata ? (
                      <details>
                        <summary className="cursor-pointer text-emerald-300">View</summary>
                        <pre className="mt-1 max-w-xs overflow-x-auto whitespace-pre-wrap break-all rounded bg-muted/50 p-2 text-[11px]">
                          {JSON.stringify(row.metadata, null, 2)}
                        </pre>
                      </details>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </Table>
            <div className="mt-3">
              <Pagination
                page={logs.data.page}
                totalPages={logs.data.totalPages}
                total={logs.data.total}
                onPage={setPage}
              />
            </div>
          </>
        ) : null}
      </Panel>
    </div>
  );
}

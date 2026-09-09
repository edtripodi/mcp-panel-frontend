import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import type {
  BeDeployRequest,
  BeProdStatusItem,
  RecreateKind,
} from "../../../../../../api/types";
import { listBeDeploys } from "../../../../../../api/managementClient";
import { ApiErrorMessage } from "../../../../../../components/ApiErrorMessage";

interface Props {
  item: BeProdStatusItem;
}

/** Tab "orders" del `BackendOpsModal`. Historial local de órdenes del MCP
 *  (`/services/deploys`) FILTRADO al slug seleccionado. Reusa la misma
 *  queryKey del `useBeMatrixData` para dedup — sin fetch nuevo, sólo
 *  filtra el cache. */
export function LocalOrdersTab({ item }: Props) {
  const query = useQuery({
    queryKey: ["infra", "prod", "be", "deploys"],
    queryFn: listBeDeploys,
    staleTime: 30_000,
  });

  const list = query.data?.items.find(
    (x) => x.service_slug === item.service_slug,
  );
  const rows = list ? [
    ...(list.last ? [list.last] : []),
    ...list.history.filter((h) => h.id !== list.last?.id),
  ] : [];

  return (
    <div className="space-y-3">
      {query.error && <ApiErrorMessage error={query.error} />}
      {query.isLoading && (
        <div className="p-4">
          <Spinner size="sm" label="Cargando órdenes…" />
        </div>
      )}
      {query.isSuccess && rows.length === 0 && (
        <p className="text-sm text-default-500 italic">
          Sin órdenes locales registradas para <code>{item.service_slug}</code>.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <OrderRow key={row.id} row={row} />
          ))}
        </ul>
      )}
    </div>
  );
}

function recreateColor(k: RecreateKind | undefined): "primary" | "warning" | "secondary" | "default" {
  if (k === "migrate") return "warning";
  if (k === "restart") return "secondary";
  if (k === "deploy") return "primary";
  return "default";
}

function statusColor(s: string): "success" | "danger" | "warning" | "default" {
  if (s === "success") return "success";
  if (s === "failed" || s === "request_failed" || s === "cancelled") return "danger";
  if (s === "running" || s === "requested") return "warning";
  return "default";
}

function OrderRow({ row }: { row: BeDeployRequest }) {
  const mig = row.migrations;
  return (
    <li className="rounded-md border border-default-200 bg-content1 p-2.5 space-y-1">
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <Chip
          size="sm"
          variant="flat"
          color={recreateColor(row.recreate)}
          className="text-[10px] h-5"
        >
          {row.recreate ?? "deploy"}
        </Chip>
        <Chip
          size="sm"
          variant="flat"
          color={statusColor(row.status)}
          className="text-[10px] h-5"
        >
          {row.status}
        </Chip>
        {row.version && (
          <code className="font-mono text-[11px] text-default-700">
            {row.version}
          </code>
        )}
        <span className="text-default-500">
          {formatDate(row.created_at)}
        </span>
        <span className="text-default-500 ml-auto">
          {row.requested_by.name}
        </span>
      </div>
      {row.detail && (
        <p className="text-xs text-default-600 opacity-80">{row.detail}</p>
      )}
      {mig && mig.ran && (
        <div className="text-xs">
          <span className="text-default-500">migraciones: </span>
          {mig.applied_apps.length === 0 ? (
            <span className="text-default-500">sin pendientes</span>
          ) : (
            <span className="font-mono">{mig.applied_apps.join(", ")}</span>
          )}
          {mig.ok === false && (
            <span className="ml-1 text-danger-700 font-semibold">· falló</span>
          )}
        </div>
      )}
      {mig && !mig.ran && row.status === "success" && (
        <p className="text-xs text-default-500 italic">
          migraciones: sonda no corrió (auto_migrate off)
        </p>
      )}
    </li>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

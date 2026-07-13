import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Braces } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  auditActionColor, auditActionLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { AuditEntry, LocalDev } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { Pagination } from "../../../components/Pagination";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { normalizePaged } from "../../../lib/pagination";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { AuditFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

const PAGE_SIZE = 50;

type AuditColumnKey =
  | "date"
  | "actor"
  | "action"
  | "target"
  | "payload";

const COLUMNS: ReadonlyArray<TableColumnSpec<AuditColumnKey>> = [
  { key: "date", label: "Fecha" },
  { key: "actor", label: "Actor" },
  { key: "action", label: "Acción", alwaysVisible: true },
  { key: "target", label: "Target" },
  { key: "payload", label: "Payload", alwaysVisible: true },
];

const TABLE_ID = "audit-table";

export interface AuditTableProps {
  filters: AuditFiltersState;
  onShowPayload: (entry: AuditEntry) => void;
}

export function AuditTable({ filters, onShowPayload }: AuditTableProps) {
  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<AuditColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<AuditColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  // actorEmail → actor_id contra el catálogo cacheado de devs.
  const { data: devs } = useQuery({
    queryKey: ["getListarDevsForAuditLookup"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs",
        { params: { enabled: "true" } })
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const actorId = useMemo<number | null>(() => {
    if (!filters.actorEmail) return null;
    const dev = (devs ?? []).find((d) => d?.email === filters.actorEmail);
    return dev?.id ?? null;
  }, [devs, filters.actorEmail]);

  // Si seleccionaron actor pero el catálogo aún no llegó (o no matchea),
  // diferimos el fetch para no perder el filtro.
  const actorReady =
    !filters.actorEmail || (devs !== undefined && actorId !== null);

  const params = filtersToServerParams(filters, actorId);
  const filterKey = useMemo(() => JSON.stringify(params), [params]);

  const [page, setPage] = useState<number>(1);
  // Al cambiar cualquier filtro volvemos a la página 1 (la página vieja puede
  // no existir en el nuevo total).
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["getListarAudit", filterKey, page],
    queryFn: async () => {
      const raw = (
        await mcp.get("/api/management/audit", {
          params: { ...params, page, page_size: PAGE_SIZE },
        })
      ).data;
      return normalizePaged<AuditEntry>(raw);
    },
    enabled: actorReady,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando audit log…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const items: AuditEntry[] = (data?.items ?? []).filter(Boolean);
  const totalPages = data?.total_pages ?? 1;
  const total = data?.total ?? items.length;

  if (items.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay entries para los filtros aplicados.
      </p>
    );
  }

  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <TableColumnsMenu
          columns={COLUMNS}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="overflow-x-auto">
        <Table
          aria-label="Audit log"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn
                key={col.key}
                aria-label={col.key === "payload" ? "Payload" : undefined}
              >
                {col.key === "payload" ? "" : col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={items}>
            {(e) => (
              <TableRow key={e.id}>
                {(columnKey) => (
                  <TableCell>
                    {renderAuditCellContent(
                      e,
                      columnKey as AuditColumnKey,
                      onShowPayload,
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col items-center gap-1">
        <p className="text-xs text-default-400">
          {total} entr{total === 1 ? "y" : "ies"}
          {totalPages > 1 && <> · pág. {page} de {totalPages}</>}
        </p>
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          isFetching={isFetching}
        />
      </div>
    </div>
  );
}

function renderAuditCellContent(
  e: AuditEntry,
  columnKey: AuditColumnKey,
  onShowPayload: (entry: AuditEntry) => void,
): React.ReactNode {
  switch (columnKey) {
    case "date":
      return (
        <span className="text-xs text-default-600">
          {formatDateTime(e.created_at)}
        </span>
      );
    case "actor":
      return e.actor ? (
        <div className="flex flex-col">
          <span className="text-sm">
            {e.actor.name ?? e.actor.email}
          </span>
          <span className="text-xs text-default-500">
            {e.actor.email}
          </span>
        </div>
      ) : (
        <span className="text-xs text-default-500 italic">
          Actor no resuelto
        </span>
      );
    case "action":
      return (
        <Chip
          size="sm"
          variant="flat"
          color={auditActionColor(e.action)}
        >
          {auditActionLabel(e.action)}
        </Chip>
      );
    case "target":
      return (
        <div className="flex flex-col">
          <code className="text-xs">{e.target_type}</code>
          <code className="text-xs text-default-500">
            #{e.target_id}
          </code>
        </div>
      );
    case "payload":
      return e.payload_json != null ? (
        <AppTooltip variant="action" title="Ver payload JSON" placement="left">
          <Button
            isIconOnly
            size="sm"
            radius="full"
            variant="light"
            onPress={() => onShowPayload(e)}
            aria-label="Ver payload"
          >
            <Braces size={15} />
          </Button>
        </AppTooltip>
      ) : null;
  }
}

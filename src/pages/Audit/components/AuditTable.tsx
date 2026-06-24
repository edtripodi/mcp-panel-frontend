import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Braces } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  auditActionColor, auditActionLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  AuditEntry, AuditPage, LocalDev,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { AuditFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

const PAGE_LIMIT = 200;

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

  const {
    data, isLoading, error, fetchNextPage,
    hasNextPage, isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["getListarAudit", params],
    queryFn: async ({ pageParam }) => {
      const merged: Record<string, string | number> = {
        ...params, limit: PAGE_LIMIT,
      };
      if (pageParam) merged.cursor = pageParam;
      return (
        await mcp.get<AuditPage>("/api/management/audit", { params: merged })
      ).data;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage?.next_cursor ?? null,
    enabled: actorReady,
    staleTime: 30_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando audit log…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const items: AuditEntry[] = (data?.pages ?? [])
    .flatMap((p) => (Array.isArray(p?.items) ? p.items : []))
    .filter(Boolean);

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

      <div className="flex justify-center">
        {hasNextPage ? (
          <Button
            size="sm"
            variant="flat"
            isLoading={isFetchingNextPage}
            onPress={() => fetchNextPage()}
          >
            Cargar más
          </Button>
        ) : (
          <p className="text-xs text-default-400 italic">
            {items.length} entr{items.length === 1 ? "y" : "ies"} ·
            {" "}fin del log.
          </p>
        )}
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
        <Tooltip content="Ver payload JSON" placement="left">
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
        </Tooltip>
      ) : null;
  }
}

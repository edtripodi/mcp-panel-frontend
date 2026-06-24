import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { scopeTypeLabel } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Grant } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { GrantsFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

type GrantsColumnKey =
  | "dev"
  | "capability"
  | "scope"
  | "created"
  | "expires"
  | "status"
  | "actions";

const COLUMNS: ReadonlyArray<TableColumnSpec<GrantsColumnKey>> = [
  { key: "dev", label: "Dev", alwaysVisible: true },
  { key: "capability", label: "Capability", alwaysVisible: true },
  { key: "scope", label: "Scope" },
  { key: "created", label: "Creado" },
  { key: "expires", label: "Expira" },
  { key: "status", label: "Estado" },
  { key: "actions", label: "Acciones", alwaysVisible: true },
];

const TABLE_ID = "grants-table";

export interface GrantsTableProps {
  filters: GrantsFiltersState;
  onRevoke: (g: Grant) => void;
}

export function GrantsTable({ filters, onRevoke }: GrantsTableProps) {
  const params = filtersToServerParams(filters);

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<GrantsColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<GrantsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarGrants", params],
    queryFn: async () => (
      await mcp.get<Grant[]>("/api/management/grants", { params })
    ).data,
    staleTime: 30_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando grants…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const grants = (data ?? []).filter(Boolean);
  if (grants.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay grants para los filtros aplicados. Sin filtros, este listado
        muestra solo tus grants directos.
      </p>
    );
  }

  const now = Date.now();
  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <TableColumnsMenu
          columns={COLUMNS}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="overflow-x-auto">
        <Table aria-label="Grants" removeWrapper classNames={TABLE_CLASS_NAMES}>
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn
                key={col.key}
                aria-label={col.key === "actions" ? "Acciones" : undefined}
              >
                {col.key === "actions" ? "" : col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={grants}>
            {(g) => (
              <TableRow key={g.id}>
                {(columnKey) => (
                  <TableCell>
                    {renderGrantsCellContent(
                      g,
                      columnKey as GrantsColumnKey,
                      now,
                      onRevoke,
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function renderGrantsCellContent(
  g: Grant,
  columnKey: GrantsColumnKey,
  now: number,
  onRevoke: (g: Grant) => void,
): React.ReactNode {
  const expired = g.is_expired ?? (
    g.expires_at != null
      && new Date(g.expires_at).getTime() < now
  );
  switch (columnKey) {
    case "dev":
      return g.dev ? (
        <div className="flex flex-col">
          <span className="text-sm">
            {g.dev.name ?? "Dev sin nombre"}
          </span>
          <span className="text-xs text-default-500">
            {g.dev.email}
          </span>
        </div>
      ) : (
        <code className="text-xs text-default-500">
          dev #{g.dev_id ?? "?"}
        </code>
      );
    case "capability":
      return <code className="text-xs">{g.capability}</code>;
    case "scope":
      return (
        <code className="text-xs">
          {scopeTypeLabel(g.scope_type)}: {g.scope_id}
        </code>
      );
    case "created":
      return (
        <span className="text-xs text-default-600">
          {formatDateTime(g.created_at)}
        </span>
      );
    case "expires":
      return (
        <span className="text-xs text-default-600">
          {g.expires_at
            ? formatDateTime(g.expires_at)
            : "Permanente"}
        </span>
      );
    case "status":
      return expired ? (
        <Chip size="sm" variant="flat" color="default">
          expirado
        </Chip>
      ) : g.expires_at == null ? (
        <Chip size="sm" variant="flat" color="warning">
          permanente
        </Chip>
      ) : (
        <Chip size="sm" variant="flat" color="success">
          activo
        </Chip>
      );
    case "actions":
      return (
        <Tooltip content="Revocar grant" placement="left">
          <Button
            isIconOnly
            size="sm"
            radius="full"
            variant="light"
            color="danger"
            onPress={() => onRevoke(g)}
            aria-label="Revocar"
          >
            <Trash2 size={15} />
          </Button>
        </Tooltip>
      );
  }
}

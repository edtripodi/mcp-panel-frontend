import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { scopeTypeLabel } from "../../../../api/labels";
import { mcp } from "../../../../api/managementClient";
import type { Grant } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../../lib/tableColumns";
import { formatDateTime } from "../../../Plans/utils/formatDateTime";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

type DevGrantsColumnKey = "capability" | "scope" | "expires" | "status";

const COLUMNS: ReadonlyArray<TableColumnSpec<DevGrantsColumnKey>> = [
  { key: "capability", label: "Capability", alwaysVisible: true },
  { key: "scope", label: "Scope" },
  { key: "expires", label: "Expira" },
  { key: "status", label: "Estado" },
];

const TABLE_ID = "dev-grants-table";

export interface GrantsCardProps {
  devEmail: string;
  /** Si true, querea sin filtros (solo grants del caller — no requiere
   *  manage_grants). Default false (filtra por dev_email — requiere cap). */
  selfMode?: boolean;
}

export function GrantsCard({ devEmail, selfMode = false }: GrantsCardProps) {
  const params = selfMode ? { include_expired: "true" } : {
    dev_email: devEmail,
    include_expired: "true",
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevGrants", devEmail, selfMode],
    queryFn: async () => (
      await mcp.get<Grant[]>("/api/management/grants", { params })
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<DevGrantsColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<DevGrantsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const grants = (data ?? []).filter(Boolean);
  const now = Date.now();
  const isExpired = (g: Grant) =>
    g.expires_at != null && new Date(g.expires_at).getTime() < now;

  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">
          Grants temporales
        </span>
        {grants.length > 0 && (
          <TableColumnsMenu
            columns={COLUMNS}
            value={columnVisibility}
            onChange={handleColumnVisibilityChange}
          />
        )}
      </CardHeader>
      <CardBody>
        {isLoading ? (
          <Spinner size="sm" label="Cargando grants…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : grants.length === 0 ? (
          <p className="text-sm text-default-500">
            Sin grants directos. El acceso se rige solo por team memberships.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table
              aria-label="Grants"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader columns={visibleColumns}>
                {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
              </TableHeader>
              <TableBody items={grants}>
                {(g) => (
                  <TableRow key={g.id}>
                    {(columnKey) => (
                      <TableCell>
                        {renderDevGrantsCellContent(
                          g,
                          columnKey as DevGrantsColumnKey,
                          isExpired(g),
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function renderDevGrantsCellContent(
  g: Grant,
  columnKey: DevGrantsColumnKey,
  expired: boolean,
): React.ReactNode {
  switch (columnKey) {
    case "capability":
      return <code className="text-xs">{g.capability}</code>;
    case "scope":
      return (
        <code className="text-xs">
          {scopeTypeLabel(g.scope_type)}: {g.scope_id}
        </code>
      );
    case "expires":
      return (
        <span className="text-xs text-default-600">
          {g.expires_at ? formatDateTime(g.expires_at) : "Permanente"}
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
  }
}

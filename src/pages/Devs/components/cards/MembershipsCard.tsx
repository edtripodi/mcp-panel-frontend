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
import type { Membership } from "../../../../api/types";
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

type MembershipsColumnKey = "team" | "kind" | "scope" | "since";

const COLUMNS: ReadonlyArray<TableColumnSpec<MembershipsColumnKey>> = [
  { key: "team", label: "Team", alwaysVisible: true },
  { key: "kind", label: "Tipo" },
  { key: "scope", label: "Scope" },
  { key: "since", label: "Desde" },
];

const TABLE_ID = "dev-memberships-table";

export interface MembershipsCardProps {
  devId: number;
}

export function MembershipsCard({ devId }: MembershipsCardProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevMemberships", devId],
    queryFn: async () => (
      await mcp.get<Membership[]>(
        `/api/management/devs/${devId}/memberships`,
      )
    ).data,
    staleTime: 5 * 60 * 1000,
  });

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<MembershipsColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<MembershipsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const memberships = (data ?? []).filter(Boolean);
  const visibleColumns = COLUMNS.filter((c) => columnVisibility[c.key] !== false);

  return (
    <Card shadow="sm">
      <CardHeader className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">
          Memberships
        </span>
        {memberships.length > 0 && (
          <TableColumnsMenu
            columns={COLUMNS}
            value={columnVisibility}
            onChange={handleColumnVisibilityChange}
          />
        )}
      </CardHeader>
      <CardBody>
        {isLoading ? (
          <Spinner size="sm" label="Cargando memberships…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : memberships.length === 0 ? (
          <p className="text-sm text-default-500">
            El dev no es miembro de ningún team.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table
              aria-label="Memberships"
              removeWrapper
              classNames={TABLE_CLASS_NAMES}
            >
              <TableHeader columns={visibleColumns}>
                {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
              </TableHeader>
              <TableBody items={memberships}>
                {(m) => (
                  <TableRow key={m.id}>
                    {(columnKey) => (
                      <TableCell>
                        {renderMembershipsCellContent(
                          m,
                          columnKey as MembershipsColumnKey,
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

function renderMembershipsCellContent(
  m: Membership,
  columnKey: MembershipsColumnKey,
): React.ReactNode {
  switch (columnKey) {
    case "team":
      return (
        <div className="flex flex-col">
          <span className="text-sm">{m.team_role.name}</span>
          <code className="text-xs text-default-500">
            {m.team_role.slug}
          </code>
        </div>
      );
    case "kind":
      return (
        <Chip size="sm" variant="flat" color="default">
          {m.team_role.kind}
        </Chip>
      );
    case "scope":
      return (
        <code className="text-xs">
          {scopeTypeLabel(m.scope_type)}: {m.scope_id}
        </code>
      );
    case "since":
      return (
        <span className="text-xs text-default-600">
          {formatDateTime(m.created_at)}
        </span>
      );
  }
}

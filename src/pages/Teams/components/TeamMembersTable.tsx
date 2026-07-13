import { Button } from "@heroui/button";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import {
  useMutation, useQuery, useQueryClient, type UseMutationResult,
} from "@tanstack/react-query";
import { UserMinus } from "lucide-react";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { Membership } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

type TeamMembersColumnKey = "dev" | "scope" | "action";

const COLUMNS: ReadonlyArray<TableColumnSpec<TeamMembersColumnKey>> = [
  { key: "dev", label: "Dev", alwaysVisible: true },
  { key: "scope", label: "Scope" },
  { key: "action", label: "Acción", alwaysVisible: true },
];

const TABLE_ID = "team-members-table";

export interface TeamMembersTableProps {
  teamSlug: string;
}

export function TeamMembersTable({ teamSlug }: TeamMembersTableProps) {
  const qc = useQueryClient();

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TeamMembersColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TeamMembersColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarTeamMembers", teamSlug],
    queryFn: async () => (
      await mcp.get<Membership[]>(
        `/api/management/teams/${teamSlug}/members`,
      )
    ).data,
    enabled: teamSlug !== "",
  });

  const removeMember = useMutation({
    mutationFn: async (m: Membership) => (
      await mcp.delete(
        `/api/management/teams/${teamSlug}/members/${m.dev.id}`,
        { params: { scope_type: m.scope_type, scope_id: m.scope_id } },
      )
    ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["getListarTeamMembers", teamSlug] });
      qc.invalidateQueries({ queryKey: ["getListarTeams"] });
    },
  });

  if (isLoading) return <Spinner size="sm" label="Cargando members…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const memberRows: Membership[] = (data ?? []).filter(Boolean);
  if (memberRows.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay members en este team todavía.
      </p>
    );
  }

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
      <Table
        aria-label="Members del team"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
      >
        <TableHeader columns={visibleColumns}>
          {(col) => (
            <TableColumn
              key={col.key}
              aria-label={col.key === "action" ? "Acción" : undefined}
            >
              {col.key === "action" ? "" : col.label}
            </TableColumn>
          )}
        </TableHeader>
        <TableBody items={memberRows}>
          {(m) => (
            <TableRow key={m.id}>
              {(columnKey) => (
                <TableCell>
                  {renderTeamMembersCellContent(
                    m,
                    columnKey as TeamMembersColumnKey,
                    removeMember,
                  )}
                </TableCell>
              )}
            </TableRow>
          )}
        </TableBody>
      </Table>
      {removeMember.isError && (
        <ApiErrorMessage error={removeMember.error} />
      )}
    </div>
  );
}

function renderTeamMembersCellContent(
  m: Membership,
  columnKey: TeamMembersColumnKey,
  removeMember: UseMutationResult<unknown, Error, Membership>,
): React.ReactNode {
  switch (columnKey) {
    case "dev":
      return (
        <div>
          <p className="text-sm font-medium">
            {m.dev?.name ?? "Dev sin nombre"}
          </p>
          <p className="text-xs text-default-500">
            {m.dev?.email ?? "Email no registrado"}
          </p>
        </div>
      );
    case "scope":
      return (
        <code className="text-xs">
          {m.scope_type}:{m.scope_id}
        </code>
      );
    case "action":
      return (
        <AppTooltip
          variant="action"
          title="Quitar del team en este scope"
          placement="left"
        >
          <Button
            isIconOnly
            size="sm"
            radius="full"
            variant="flat"
            color="danger"
            isLoading={
              removeMember.isPending &&
              removeMember.variables?.id === m.id
            }
            aria-label="Quitar member"
            onPress={() => removeMember.mutate(m)}
          >
            <UserMinus size={16} />
          </Button>
        </AppTooltip>
      );
  }
}

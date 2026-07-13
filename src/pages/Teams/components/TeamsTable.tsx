import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import { teamKindLabel, useTeamKinds } from "../../../api/teamKinds";
import type { Team, TeamKind } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import type { TeamsFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

type TeamsColumnKey =
  | "slug"
  | "name"
  | "kind"
  | "members"
  | "default_capabilities";

const COLUMNS: ReadonlyArray<TableColumnSpec<TeamsColumnKey>> = [
  { key: "slug", label: "Slug", alwaysVisible: true },
  { key: "name", label: "Nombre", alwaysVisible: true },
  { key: "kind", label: "Tipo" },
  { key: "members", label: "Members" },
  { key: "default_capabilities", label: "Default capabilities" },
];

const TABLE_ID = "teams-table";

export interface TeamsTableProps {
  filters: TeamsFiltersState;
  onSelectSlug: (slug: string) => void;
}

export function TeamsTable({ filters, onSelectSlug }: TeamsTableProps) {
  const { data: kinds } = useTeamKinds();
  const params = filtersToServerParams(filters);

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<TeamsColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<TeamsColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarTeams", params],
    queryFn: async () => (
      await mcp.get<Team[]>("/api/management/teams", { params })
    ).data,
    staleTime: 30_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando teams…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const teams: Team[] = (data ?? []).filter(Boolean);
  if (teams.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay teams registrados para este filtro.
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
        aria-label="Teams"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
        selectionMode="single"
        onRowAction={(key) => onSelectSlug(String(key))}
      >
        <TableHeader columns={visibleColumns}>
          {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
        </TableHeader>
        <TableBody items={teams}>
          {(t) => (
            <TableRow key={t.slug}>
              {(columnKey) => (
                <TableCell>
                  {renderTeamsCellContent(t, columnKey as TeamsColumnKey, kinds)}
                </TableCell>
              )}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function renderTeamsCellContent(
  t: Team,
  columnKey: TeamsColumnKey,
  kinds: TeamKind[] | undefined,
): React.ReactNode {
  switch (columnKey) {
    case "slug":
      return <code className="text-xs text-foreground">{t.slug}</code>;
    case "name":
      return t.name ?? "Team sin nombre";
    case "kind":
      return (
        <AppTooltip variant="action" title={`slug: ${t.kind}`} placement="top">
          <Chip size="sm" variant="flat" color="default">
            {teamKindLabel(kinds, t.kind)}
          </Chip>
        </AppTooltip>
      );
    case "members":
      return (
        <Chip size="sm" variant="flat" color="primary">
          {t.member_count ?? 0}
        </Chip>
      );
    case "default_capabilities":
      return (t.default_capabilities ?? []).length === 0 ? (
        <span className="text-default-500 text-xs">
          Solo capabilities heredadas del tipo
        </span>
      ) : (
        <div className="flex flex-wrap gap-1">
          {(t.default_capabilities ?? [])
            .filter(Boolean)
            .map((c) => (
              <Chip key={c} size="sm" variant="flat">{c}</Chip>
            ))}
        </div>
      );
  }
}

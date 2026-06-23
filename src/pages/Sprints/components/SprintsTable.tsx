import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  scopeTypeLabel,
  sprintStatusColor, sprintStatusLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { SprintLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { SprintsFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

export interface SprintsTableProps {
  filters: SprintsFiltersState;
  onSelectSprint: (sprintId: number) => void;
}

export function SprintsTable({
  filters, onSelectSprint,
}: SprintsTableProps) {
  // Si mine_only: leemos /sprints/mine (no acepta filtros extra).
  // Si no: leemos /sprints con los filtros server-side.
  const mineOnly = filters.mineOnly;
  const params = filtersToServerParams(filters);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarSprints", mineOnly, params],
    queryFn: async () => {
      if (mineOnly) {
        return (
          await mcp.get<SprintLite[]>("/api/management/sprints/mine")
        ).data;
      }
      return (
        await mcp.get<SprintLite[]>("/api/management/sprints", { params })
      ).data;
    },
    staleTime: 60_000,
  });

  // Cuando mine_only=true, los demás filtros se aplican client-side
  // (el endpoint /mine no los acepta).
  const sprints: SprintLite[] = useMemo(() => {
    const raw = (data ?? []).filter(Boolean);
    if (!mineOnly) return raw;
    return raw.filter((s) => {
      if (filters.status && s.status !== filters.status) return false;
      if (filters.scopeType && s.scope_type !== filters.scopeType) return false;
      if (filters.scopeId && s.scope_id !== filters.scopeId) return false;
      if (filters.ownerTeamSlug
          && s.owner_team_role_slug !== filters.ownerTeamSlug) return false;
      return true;
    });
  }, [data, mineOnly, filters]);

  if (isLoading) return <Spinner size="sm" label="Cargando sprints…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (sprints.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        No hay sprints para estos filtros.
      </p>
    );
  }

  return (
    <Table
      aria-label="Sprints"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSprint(Number(key))}
    >
      <TableHeader>
        <TableColumn>Sprint</TableColumn>
        <TableColumn>Estado</TableColumn>
        <TableColumn>Scope</TableColumn>
        <TableColumn>Owner team</TableColumn>
        <TableColumn>Período</TableColumn>
      </TableHeader>
      <TableBody>
        {sprints.map((s) => (
          <TableRow key={s.id}>
            <TableCell>
              <div className="flex flex-col">
                <span className="text-sm font-medium">{s.title}</span>
                <code className="text-xs text-default-500">
                  #{s.id} · {s.slug}
                </code>
              </div>
            </TableCell>
            <TableCell>
              <Chip
                size="sm"
                variant="flat"
                color={sprintStatusColor(s.status)}
              >
                {sprintStatusLabel(s.status)}
              </Chip>
            </TableCell>
            <TableCell>
              <code className="text-xs">
                {scopeTypeLabel(s.scope_type)}: {s.scope_id}
              </code>
            </TableCell>
            <TableCell>
              <code className="text-xs">{s.owner_team_role_slug}</code>
            </TableCell>
            <TableCell>
              <div className="flex flex-col text-xs text-default-600">
                <span>Inicio: {formatDateTime(s.starts_at)}</span>
                <span>Fin: {formatDateTime(s.ends_at)}</span>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

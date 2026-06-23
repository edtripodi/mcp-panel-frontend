import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import { teamKindLabel, useTeamKinds } from "../../../api/teamKinds";
import type { Team } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import type { TeamsFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

export interface TeamsTableProps {
  filters: TeamsFiltersState;
  onSelectSlug: (slug: string) => void;
}

export function TeamsTable({ filters, onSelectSlug }: TeamsTableProps) {
  const { data: kinds } = useTeamKinds();
  const params = filtersToServerParams(filters);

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

  return (
    <Table
      aria-label="Teams"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSlug(String(key))}
    >
      <TableHeader>
        <TableColumn>Slug</TableColumn>
        <TableColumn>Nombre</TableColumn>
        <TableColumn>Tipo</TableColumn>
        <TableColumn>Members</TableColumn>
        <TableColumn>Default capabilities</TableColumn>
      </TableHeader>
      <TableBody>
        {teams.map((t) => (
          <TableRow key={t.slug}>
            <TableCell>
              <code className="text-xs text-foreground">{t.slug}</code>
            </TableCell>
            <TableCell>
              {t.name ?? "Team sin nombre"}
            </TableCell>
            <TableCell>
              <Tooltip content={`slug: ${t.kind}`} placement="top">
                <Chip size="sm" variant="flat" color="default">
                  {teamKindLabel(kinds, t.kind)}
                </Chip>
              </Tooltip>
            </TableCell>
            <TableCell>
              <Chip size="sm" variant="flat" color="primary">
                {t.member_count ?? 0}
              </Chip>
            </TableCell>
            <TableCell>
              {(t.default_capabilities ?? []).length === 0 ? (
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
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

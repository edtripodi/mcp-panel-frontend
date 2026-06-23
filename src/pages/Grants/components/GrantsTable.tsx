import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { scopeTypeLabel } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Grant } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { GrantsFiltersState } from "../types/filters";
import { filtersToServerParams } from "../utils/serializeFilters";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface GrantsTableProps {
  filters: GrantsFiltersState;
  onRevoke: (g: Grant) => void;
}

export function GrantsTable({ filters, onRevoke }: GrantsTableProps) {
  const params = filtersToServerParams(filters);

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

  return (
    <div className="overflow-x-auto">
      <Table aria-label="Grants" removeWrapper classNames={TABLE_CLASS_NAMES}>
        <TableHeader>
          <TableColumn>Dev</TableColumn>
          <TableColumn>Capability</TableColumn>
          <TableColumn>Scope</TableColumn>
          <TableColumn>Creado</TableColumn>
          <TableColumn>Expira</TableColumn>
          <TableColumn>Estado</TableColumn>
          <TableColumn aria-label="Acciones">{""}</TableColumn>
        </TableHeader>
        <TableBody>
          {grants.map((g) => {
            const expired = g.is_expired ?? (
              g.expires_at != null
                && new Date(g.expires_at).getTime() < now
            );
            return (
              <TableRow key={g.id}>
                <TableCell>
                  {g.dev ? (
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
                  )}
                </TableCell>
                <TableCell>
                  <code className="text-xs">{g.capability}</code>
                </TableCell>
                <TableCell>
                  <code className="text-xs">
                    {scopeTypeLabel(g.scope_type)}: {g.scope_id}
                  </code>
                </TableCell>
                <TableCell>
                  <span className="text-xs text-default-600">
                    {formatDateTime(g.created_at)}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="text-xs text-default-600">
                    {g.expires_at
                      ? formatDateTime(g.expires_at)
                      : "Permanente"}
                  </span>
                </TableCell>
                <TableCell>
                  {expired ? (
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
                  )}
                </TableCell>
                <TableCell>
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
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

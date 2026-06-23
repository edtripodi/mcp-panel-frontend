import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Braces } from "lucide-react";
import { useMemo } from "react";
import {
  auditActionColor, auditActionLabel,
} from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type {
  AuditEntry, AuditPage, LocalDev,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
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

export interface AuditTableProps {
  filters: AuditFiltersState;
  onShowPayload: (entry: AuditEntry) => void;
}

export function AuditTable({ filters, onShowPayload }: AuditTableProps) {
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

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <Table
          aria-label="Audit log"
          removeWrapper
          classNames={TABLE_CLASS_NAMES}
        >
          <TableHeader>
            <TableColumn>Fecha</TableColumn>
            <TableColumn>Actor</TableColumn>
            <TableColumn>Acción</TableColumn>
            <TableColumn>Target</TableColumn>
            <TableColumn aria-label="Payload">{""}</TableColumn>
          </TableHeader>
          <TableBody>
            {items.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <span className="text-xs text-default-600">
                    {formatDateTime(e.created_at)}
                  </span>
                </TableCell>
                <TableCell>
                  {e.actor ? (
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
                  )}
                </TableCell>
                <TableCell>
                  <Chip
                    size="sm"
                    variant="flat"
                    color={auditActionColor(e.action)}
                  >
                    {auditActionLabel(e.action)}
                  </Chip>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <code className="text-xs">{e.target_type}</code>
                    <code className="text-xs text-default-500">
                      #{e.target_id}
                    </code>
                  </div>
                </TableCell>
                <TableCell>
                  {e.payload_json != null && (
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
                  )}
                </TableCell>
              </TableRow>
            ))}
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

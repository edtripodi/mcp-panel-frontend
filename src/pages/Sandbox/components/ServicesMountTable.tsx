import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQueries, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { LocalDev, MountState, ServiceLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { DevName } from "../../../components/DevName";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import {
  getStoredVisibility, setStoredVisibility,
  type TableColumnSpec, type TableColumnVisibility,
} from "../../../lib/tableColumns";
import type { SandboxFilters } from "../types/filters";
import { formatLeaseTtl } from "../utils/formatLeaseTtl";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50 data-[selected=true]:bg-primary-50",
};

const STALE_MS = 5 * 60 * 1000;

type ServicesMountColumnKey =
  | "service" | "label" | "holder" | "ttl" | "queue" | "worktrees";

const COLUMNS: ReadonlyArray<TableColumnSpec<ServicesMountColumnKey>> = [
  { key: "service", label: "Service", alwaysVisible: true },
  { key: "label", label: "Label activo" },
  { key: "holder", label: "Holder" },
  { key: "ttl", label: "TTL" },
  { key: "queue", label: "Cola" },
  { key: "worktrees", label: "Worktrees" },
];

const TABLE_ID = "sandbox-services-mount-table";

interface Row {
  service: ServiceLite;
  mount: MountState | null;
  isLoading: boolean;
  error: unknown;
}

export interface ServicesMountTableProps {
  filters: SandboxFilters;
  selectedSlug: string | null;
  onSelectSlug: (slug: string) => void;
}

function matches(s: ServiceLite, q: string): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return (
    s.slug.toLowerCase().includes(needle)
    || s.name.toLowerCase().includes(needle)
    || (s.stack ?? "").toLowerCase().includes(needle)
    || (s.domain ?? "").toLowerCase().includes(needle)
  );
}

export function ServicesMountTable(
  { filters, selectedSlug, onSelectSlug }: ServicesMountTableProps,
) {
  const { workspace } = useWorkspace();

  const services = useQuery({
    queryKey: ["getListarServicesForSandbox"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });

  const devsQuery = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: STALE_MS,
    refetchOnMount: false,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsQuery.data ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsQuery.data]);

  // Set de slugs que el caller puede leer. `workspace.services` viene del
  // /me/workspace y ya está filtrado por ACL. Los que no están acá tirarían
  // 403 en el fan-out — mejor no llamarlos (P0 del análisis de HAR).
  const readableSlugs = useMemo(() => {
    return new Set(workspace.services.map((s) => s.slug));
  }, [workspace.services]);

  const filteredServices = useMemo(() => {
    const all = (services.data ?? []).filter(Boolean);
    return all
      // ACL: no hacemos fan-out sobre lo que no podemos leer.
      .filter((s) => readableSlugs.has(s.slug))
      .filter((s) => matches(s, filters.serviceSearch))
      .filter((s) => !filters.stackFilter || s.stack === filters.stackFilter);
  }, [
    services.data, readableSlugs,
    filters.serviceSearch, filters.stackFilter,
  ]);

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<ServicesMountColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<ServicesMountColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const mountQueries = useQueries({
    queries: filteredServices.map((s) => ({
      queryKey: ["getMountState", s.slug] as const,
      queryFn: async () => (
        await mcp.get<MountState>(
          `/api/management/services/${s.slug}/mount`,
        )
      ).data,
      staleTime: STALE_MS,
      refetchOnMount: false,
    })),
  });

  if (services.isLoading) {
    return <Spinner size="sm" label="Cargando services…" />;
  }
  if (services.error) return <ApiErrorMessage error={services.error} />;

  const rows: Row[] = filteredServices.map((s, i) => {
    const q = mountQueries[i];
    return {
      service: s,
      mount: q?.data ?? null,
      isLoading: q?.isLoading ?? true,
      error: q?.error ?? null,
    };
  });

  // Filtro client-side autorizado: subset ya cargado del fan-out.
  const displayed = filters.onlyLeased
    ? rows.filter((r) => r.mount?.held_by_dev_id != null)
    : rows;

  if (displayed.length === 0) {
    const hasFilter = Boolean(
      filters.serviceSearch || filters.stackFilter || filters.onlyLeased,
    );
    return (
      <p className="text-default-500 text-sm p-3">
        {hasFilter
          ? "Ningún service coincide con los filtros."
          : "No hay services legibles para tu usuario."}
      </p>
    );
  }

  const selectedKeys = selectedSlug ? new Set([selectedSlug]) : new Set<string>();
  const visibleColumns = COLUMNS.filter(
    (c) => columnVisibility[c.key] !== false,
  );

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
        aria-label="Sandbox mount por service"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
        selectionMode="single"
        selectedKeys={selectedKeys}
        onRowAction={(key) => onSelectSlug(String(key))}
      >
        <TableHeader columns={visibleColumns}>
          {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
        </TableHeader>
        <TableBody items={displayed}>
          {(row) => (
            <TableRow key={row.service.slug}>
              {(columnKey) => (
                <TableCell>
                  {renderCellContent(
                    row,
                    columnKey as ServicesMountColumnKey,
                    devsById,
                  )}
                </TableCell>
              )}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function renderCellContent(
  row: Row,
  columnKey: ServicesMountColumnKey,
  devsById: Map<number, LocalDev>,
): React.ReactNode {
  const { service, mount, isLoading, error } = row;
  switch (columnKey) {
    case "service":
      return (
        <div className="flex flex-col">
          <code className="text-xs text-foreground">{service.slug}</code>
          <span className="text-xs text-default-500">
            {service.name ?? "Service sin nombre"}
          </span>
        </div>
      );
    case "label":
      if (isLoading) return <Spinner size="sm" />;
      if (error) return <ApiErrorMessage error={error} variant="inline" />;
      if (!mount) {
        return (
          <span className="text-default-500 text-xs">
            Mount no disponible
          </span>
        );
      }
      return <code className="text-xs">{mount.applied_label}</code>;
    case "holder":
      if (!mount) return null;
      if (mount.held_by_dev_id == null) {
        return <span className="text-default-500 text-xs">Sin holder</span>;
      }
      return <DevName devId={mount.held_by_dev_id} devsById={devsById} />;
    case "ttl":
      if (!mount) return null;
      return (
        <span className="text-xs">{formatLeaseTtl(mount.expires_in_sec)}</span>
      );
    case "queue": {
      if (!mount) return null;
      const n = mount.queue.length;
      return n === 0
        ? <span className="text-default-500 text-xs">Vacía</span>
        : <Chip size="sm" color="warning" variant="flat">{n} esperando</Chip>;
    }
    case "worktrees":
      if (!mount) return null;
      return <span className="text-xs">{mount.worktrees.length}</span>;
  }
}

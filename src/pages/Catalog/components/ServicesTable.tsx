import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { ServiceLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

type ServicesColumnKey = "slug" | "name" | "stack" | "domain";

const COLUMNS: ReadonlyArray<TableColumnSpec<ServicesColumnKey>> = [
  { key: "slug", label: "Slug", alwaysVisible: true },
  { key: "name", label: "Nombre", alwaysVisible: true },
  { key: "stack", label: "Stack" },
  { key: "domain", label: "Dominio / área" },
];

const TABLE_ID = "services-table";

export interface ServicesTableProps {
  search: string;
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

export function ServicesTable({ search, onSelectSlug }: ServicesTableProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarServices"],
    queryFn: async () => (
      await mcp.get<ServiceLite[]>("/api/management/services")
    ).data,
    staleTime: 60_000,
  });

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<ServicesColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<ServicesColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  if (isLoading) return <Spinner size="sm" label="Cargando services…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const all = (data ?? []).filter(Boolean);
  // Filtro client-side autorizado: lista LITE del catálogo, sin paginación.
  const items = all.filter((s) => matches(s, search));

  if (items.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        {search
          ? "Ningún service coincide con la búsqueda."
          : "No hay services registrados en el catálogo."}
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
        aria-label="Services"
        removeWrapper
        classNames={TABLE_CLASS_NAMES}
        selectionMode="single"
        onRowAction={(key) => onSelectSlug(String(key))}
      >
        <TableHeader columns={visibleColumns}>
          {(col) => <TableColumn key={col.key}>{col.label}</TableColumn>}
        </TableHeader>
        <TableBody items={items}>
          {(s) => (
            <TableRow key={s.slug}>
              {(columnKey) => (
                <TableCell>
                  {renderServicesCellContent(s, columnKey as ServicesColumnKey)}
                </TableCell>
              )}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function renderServicesCellContent(
  s: ServiceLite,
  columnKey: ServicesColumnKey,
): React.ReactNode {
  switch (columnKey) {
    case "slug":
      return <code className="text-xs text-foreground">{s.slug}</code>;
    case "name":
      return s.name ?? "Service sin nombre";
    case "stack":
      return s.stack ? (
        <Chip size="sm" variant="flat" color="secondary">
          {s.stack}
        </Chip>
      ) : (
        <span className="text-default-500 text-xs">
          Stack no declarado
        </span>
      );
    case "domain":
      return s.domain ? (
        <span className="text-xs text-default-600">{s.domain}</span>
      ) : (
        <span className="text-default-500 text-xs">
          Dominio no declarado
        </span>
      );
  }
}

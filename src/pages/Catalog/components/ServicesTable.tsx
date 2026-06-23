import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { ServiceLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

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

  return (
    <Table
      aria-label="Services"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSlug(String(key))}
    >
      <TableHeader>
        <TableColumn>Slug</TableColumn>
        <TableColumn>Nombre</TableColumn>
        <TableColumn>Stack</TableColumn>
        <TableColumn>Dominio / área</TableColumn>
      </TableHeader>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.slug}>
            <TableCell>
              <code className="text-xs text-foreground">{s.slug}</code>
            </TableCell>
            <TableCell>{s.name ?? "Service sin nombre"}</TableCell>
            <TableCell>
              {s.stack ? (
                <Chip size="sm" variant="flat" color="secondary">
                  {s.stack}
                </Chip>
              ) : (
                <span className="text-default-500 text-xs">
                  Stack no declarado
                </span>
              )}
            </TableCell>
            <TableCell>
              {s.domain ? (
                <span className="text-xs text-default-600">{s.domain}</span>
              ) : (
                <span className="text-default-500 text-xs">
                  Dominio no declarado
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

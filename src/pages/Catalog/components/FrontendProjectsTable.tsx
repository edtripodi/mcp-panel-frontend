import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { FrontendProjectLite } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";

const TABLE_CLASS_NAMES = {
  th: "text-left bg-default-100 text-default-700 font-semibold uppercase " +
      "text-xs tracking-wide first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3 align-top",
  tr: "border-b border-default-200 last:border-b-0 cursor-pointer " +
      "hover:bg-default-50",
};

export interface FrontendProjectsTableProps {
  search: string;
  onSelectSlug: (slug: string) => void;
}

function matches(fe: FrontendProjectLite, q: string): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return (
    fe.slug.toLowerCase().includes(needle)
    || fe.name.toLowerCase().includes(needle)
    || (fe.stack ?? "").toLowerCase().includes(needle)
    || (fe.consumes ?? []).some(
      (c) => c.toLowerCase().includes(needle),
    )
  );
}

export function FrontendProjectsTable({
  search,
  onSelectSlug,
}: FrontendProjectsTableProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarFrontendProjects"],
    queryFn: async () => (
      await mcp.get<FrontendProjectLite[]>("/api/management/frontend_projects")
    ).data,
    staleTime: 60_000,
  });

  if (isLoading) return <Spinner size="sm" label="Cargando frontend projects…" />;
  if (error) return <ApiErrorMessage error={error} />;

  const all = (data ?? []).filter(Boolean);
  // Filtro client-side autorizado: lista LITE del catálogo, sin paginación.
  const items = all.filter((fe) => matches(fe, search));

  if (items.length === 0) {
    return (
      <p className="text-default-500 text-sm">
        {search
          ? "Ningún frontend project coincide con la búsqueda."
          : "No hay frontend projects registrados en el catálogo."}
      </p>
    );
  }

  return (
    <Table
      aria-label="Frontend projects"
      removeWrapper
      classNames={TABLE_CLASS_NAMES}
      selectionMode="single"
      onRowAction={(key) => onSelectSlug(String(key))}
    >
      <TableHeader>
        <TableColumn>Slug</TableColumn>
        <TableColumn>Nombre</TableColumn>
        <TableColumn>Stack</TableColumn>
        <TableColumn>Consume</TableColumn>
      </TableHeader>
      <TableBody>
        {items.map((fe) => {
          const consumes = (fe.consumes ?? []).filter(Boolean);
          return (
            <TableRow key={fe.slug}>
              <TableCell>
                <code className="text-xs text-foreground">{fe.slug}</code>
              </TableCell>
              <TableCell>{fe.name ?? "Frontend sin nombre"}</TableCell>
              <TableCell>
                {fe.stack ? (
                  <Chip size="sm" variant="flat" color="secondary">
                    {fe.stack}
                  </Chip>
                ) : (
                  <span className="text-default-500 text-xs">
                    Stack no declarado
                  </span>
                )}
              </TableCell>
              <TableCell>
                {consumes.length === 0 ? (
                  <span className="text-default-500 text-xs">
                    No consume backends registrados
                  </span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {consumes.map((slug) => (
                      <Chip key={slug} size="sm" variant="flat">{slug}</Chip>
                    ))}
                  </div>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

import { ReactNode, useState } from "react";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Input } from "@heroui/input";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { mcp } from "../api/managementClient";
import { SSOUser, SSOUsersPage } from "../api/types";

const TABLE_CLASS_NAMES = {
  th: "sticky top-0 z-10 text-left bg-default-100 text-default-700 " +
      "font-semibold uppercase text-xs tracking-wide " +
      "first:rounded-l-md last:rounded-r-md",
  td: "text-left py-3",
  tr: "border-b border-default-200 last:border-b-0",
};

export interface SSOUsersPickerProps {
  /** Render-prop para la columna de acción de cada row. Recibe el user
   *  resuelto (con cross-ref al `local_dev` del MCP) y devuelve el botón
   *  o nodo que el caller quiera mostrar. */
  renderAction: (user: SSOUser) => ReactNode;
  /** Filtro client-side opcional (ej. ocultar service accounts). */
  filterUser?: (user: SSOUser) => boolean;
  /** Placeholder del input de búsqueda. */
  placeholder?: string;
  /** Mensaje cuando results.length === 0. */
  emptyMessage?: string;
  /** queryKey extra para isolar la cache cuando dos pickers coexisten. */
  queryScope?: string;
}

/** Lista paginada de SSO users del auth, con buscador (`q=`) y acción
 *  configurable por row. Reusable entre DevsPage, TeamsPage, y futuras
 *  pantallas que necesiten pickear un SSO user. */
export function SSOUsersPicker({
  renderAction, filterUser, placeholder, emptyMessage, queryScope = "default",
}: SSOUsersPickerProps) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarSSOUsers", queryScope, q, page],
    queryFn: async () => (
      await mcp.get<SSOUsersPage>("/api/management/sso/users", {
        params: { q: q || undefined, page },
      })
    ).data,
    placeholderData: keepPreviousData,
  });

  const all: SSOUser[] = (data?.results ?? []).filter(Boolean);
  const results = filterUser ? all.filter(filterUser) : all;
  const count = data?.count ?? 0;
  const hasNext = !!data?.next;

  return (
    <div className="space-y-3">
      <Input
        size="sm"
        variant="bordered"
        value={q}
        onValueChange={(v) => { setQ(v); setPage(1); }}
        placeholder={placeholder ?? "Buscar por nombre / username / email…"}
        isClearable
        onClear={() => { setQ(""); setPage(1); }}
      />

      {isLoading && !data ? (
        <Spinner size="sm" label="Cargando SSO users…" />
      ) : error ? (
        <Chip size="sm" color="danger" variant="flat">
          Error: {String(error)}
        </Chip>
      ) : results.length === 0 ? (
        <p className="text-default-500">
          {emptyMessage ?? "Sin resultados."}
        </p>
      ) : (
        <>
          <Table
            aria-label="Users del SSO"
            removeWrapper
            classNames={TABLE_CLASS_NAMES}
          >
            <TableHeader>
              <TableColumn>Usuario</TableColumn>
              <TableColumn>Email</TableColumn>
              <TableColumn>Estado MCP</TableColumn>
              <TableColumn>Acción</TableColumn>
            </TableHeader>
            <TableBody>
              {results.map((u) => (
                <TableRow key={u.sso_subject}>
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">
                        {u.name || u.username || "—"}
                      </p>
                      <p className="text-xs text-default-400">
                        {u.username ?? "—"} · sub={u.sso_subject ?? "—"}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="text-default-600">
                    {u.email ?? "—"}
                  </TableCell>
                  <TableCell>
                    <SSOUserStatusChip user={u} />
                  </TableCell>
                  <TableCell>{renderAction(u)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Divider />
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="flat"
              isDisabled={page === 1}
              onPress={() => setPage(Math.max(1, page - 1))}
            >
              ‹ Prev
            </Button>
            <span className="text-default-500 text-sm">
              Página {page} · {count} totales
            </span>
            <Button
              size="sm"
              variant="flat"
              isDisabled={!hasNext}
              onPress={() => setPage(page + 1)}
            >
              Next ›
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function SSOUserStatusChip({ user }: { user: SSOUser }) {
  const local = user.local_dev;
  if (!local) return <Chip size="sm" variant="bordered">no agregado</Chip>;
  if (local.is_enabled) {
    return <Chip size="sm" color="success" variant="flat">habilitado</Chip>;
  }
  return <Chip size="sm" color="warning" variant="flat">deshabilitado</Chip>;
}

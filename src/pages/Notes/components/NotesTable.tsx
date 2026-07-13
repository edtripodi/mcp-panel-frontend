import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { Pagination } from "../../../components/Pagination";
import { TableColumnsMenu } from "../../../components/TableColumnsMenu";
import { normalizePaged } from "../../../lib/pagination";
import {
  getStoredVisibility, setStoredVisibility, type TableColumnSpec,
  type TableColumnVisibility,
} from "../../../lib/tableColumns";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { PLANS_TABLE_CLASS_NAMES } from "../../Plans/utils/tableClassNames";
import type { NotesFilters } from "../types/filters";
import { formatNoteBodyPreview } from "../utils/formatNoteBody";
import { PRIORITY_COLOR } from "../utils/noteChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";

const PAGE_SIZE = 25;

const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";

type NotesColumnKey =
  | "id"
  | "priority"
  | "content"
  | "remind_at"
  | "created_at";

const COLUMNS: ReadonlyArray<TableColumnSpec<NotesColumnKey>> = [
  { key: "id", label: "#", alwaysVisible: true },
  { key: "priority", label: "Prio" },
  { key: "content", label: "Contenido", alwaysVisible: true },
  { key: "remind_at", label: "Recordatorio" },
  { key: "created_at", label: "Creada" },
];

const TABLE_ID = "notes-table";

export interface NotesTableProps {
  filters: NotesFilters;
  onSelectNote: (noteId: number) => void;
}

export function NotesTable({ filters, onSelectNote }: NotesTableProps) {
  const params = useMemo(() => filtersToServerParams(filters), [filters]);
  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const [columnVisibility, setColumnVisibility] = useState<
    TableColumnVisibility<NotesColumnKey>
  >(() => getStoredVisibility(TABLE_ID, COLUMNS));

  useEffect(() => {
    setColumnVisibility(getStoredVisibility(TABLE_ID, COLUMNS));
  }, []);

  const handleColumnVisibilityChange = (
    next: TableColumnVisibility<NotesColumnKey>,
  ) => {
    setColumnVisibility(next);
    setStoredVisibility(TABLE_ID, next);
  };

  const [page, setPage] = useState<number>(1);
  // Al cambiar cualquier filtro volvemos a la página 1.
  useEffect(() => {
    setPage(1);
  }, [queryKey]);

  // Paginación offset-based server-side (FR #1636). Filtros server-side:
  // status/id/target_dev_id/priority/q (FR #1711). Nada de filtrado
  // client-side — rompería la paginación (regla 23).
  // Nota: `?id=` devuelve array (una page); normalizePaged lo envuelve.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["getListarNotes", queryKey, page],
    queryFn: async () => {
      const raw = (
        await mcp.get("/api/management/notes", {
          params: { ...params, page, page_size: PAGE_SIZE },
        })
      ).data;
      return normalizePaged<Note>(raw);
    },
    placeholderData: keepPreviousData,
  });

  const items = useMemo(() => (data?.items ?? []).filter(Boolean), [data]);
  const totalPages = data?.total_pages ?? 1;
  const total = data?.total ?? items.length;

  if (isLoading) return <Spinner size="sm" label="Cargando notas…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (items.length === 0) {
    return (
      <p className="text-default-500 mt-2">
        {filters.id ? (
          <>
            No existe la nota <code>#{filters.id}</code> o no tenés permisos
            para verla.
          </>
        ) : filters.view === "archived"
          ? "No tenés notas archivadas que matcheen estos filtros."
          : filters.view === "all"
            ? "No hay notas que matcheen estos filtros."
            : "No tenés notas activas. Creá una con el botón \"Crear nota\"."}
      </p>
    );
  }

  const isCol = (k: NotesColumnKey) => columnVisibility[k] !== false;
  const visibleColumns = COLUMNS.filter((c) => isCol(c.key));

  const responsiveClass = (key: NotesColumnKey): string => {
    switch (key) {
      case "priority":
        return HIDE_ON_SM;
      case "remind_at":
      case "created_at":
        return HIDE_ON_MD;
      default:
        return "";
    }
  };

  // Layout 3-filas: counter+columns menu fijo arriba, tabla scrolleable en
  // el medio, paginador anclado al pie (mismo patrón que PlansTable /
  // PlansCards / NotesCards).
  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {total} nota{total === 1 ? "" : "s"}
          {totalPages > 1 && <> · pág. {page} de {totalPages}</>}
        </p>
        <TableColumnsMenu
          columns={COLUMNS}
          value={columnVisibility}
          onChange={handleColumnVisibilityChange}
        />
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        <Table
          aria-label="Notas"
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => onSelectNote(Number(key))}
        >
          <TableHeader columns={visibleColumns}>
            {(col) => (
              <TableColumn key={col.key} className={responsiveClass(col.key)}>
                {col.label}
              </TableColumn>
            )}
          </TableHeader>
          <TableBody items={items}>
            {(n) => (
              <TableRow key={n.id} className="cursor-pointer">
                {(columnKey) => (
                  <TableCell
                    className={responsiveClass(columnKey as NotesColumnKey)}
                  >
                    {renderNotesCellContent(
                      n,
                      columnKey as NotesColumnKey,
                      { showPriorityInline: isCol("priority") },
                    )}
                  </TableCell>
                )}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex-shrink-0">
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          isFetching={isFetching}
        />
      </div>
    </div>
  );
}

function renderNotesCellContent(
  n: Note,
  columnKey: NotesColumnKey,
  inlineChips: { showPriorityInline: boolean },
): React.ReactNode {
  switch (columnKey) {
    case "id":
      return <code className="text-xs text-default-600">#{n.id}</code>;
    case "priority":
      return n.priority ? (
        <Chip size="sm" variant="flat" color={PRIORITY_COLOR[n.priority]}>
          {PLAN_PRIORITY_LABELS[n.priority]}
        </Chip>
      ) : (
        <span className="text-default-400 text-xs">Sin prioridad</span>
      );
    case "content":
      return (
        <div className="flex flex-col">
          <span className="text-sm">
            {formatNoteBodyPreview(n.body_md)}
          </span>
          {/* En mobile mostramos prio + overdue inline cuando la columna
              dedicada está oculta. */}
          <div className="flex md:hidden gap-1 mt-1">
            {inlineChips.showPriorityInline && n.priority && (
              <Chip size="sm" variant="flat" color={PRIORITY_COLOR[n.priority]}>
                {PLAN_PRIORITY_LABELS[n.priority]}
              </Chip>
            )}
            {n.is_overdue && (
              <Chip
                size="sm"
                variant="flat"
                color="danger"
                startContent={<AlertTriangle size={12} />}
              >
                Vencido
              </Chip>
            )}
          </div>
        </div>
      );
    case "remind_at":
      return n.remind_at ? (
        <div className="flex flex-col gap-1">
          <AppTooltip variant="action" title={n.remind_at}>
            <span className={
              n.is_overdue
                ? "text-xs text-danger font-medium"
                : "text-xs text-default-600"
            }>
              {formatDateTime(n.remind_at)}
            </span>
          </AppTooltip>
          {n.is_overdue && (
            <Chip
              size="sm"
              variant="flat"
              color="danger"
              startContent={<AlertTriangle size={12} />}
            >
              Vencido
            </Chip>
          )}
        </div>
      ) : (
        <span className="text-default-400 text-xs">Sin recordatorio</span>
      );
    case "created_at":
      return (
        <span className="text-xs text-default-600">
          {formatDateTime(n.created_at)}
        </span>
      );
  }
}

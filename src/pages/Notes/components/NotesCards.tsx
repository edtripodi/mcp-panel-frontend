import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Clock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import { Pagination } from "../../../components/Pagination";
import { normalizePaged } from "../../../lib/pagination";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import type { NotesFilters } from "../types/filters";
import {
  formatNoteBodyPreview, formatNoteBodyRest,
} from "../utils/formatNoteBody";
import { PRIORITY_COLOR } from "../utils/noteChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";

const PAGE_SIZE = 25;

export interface NotesCardsProps {
  filters: NotesFilters;
  onSelectNote: (noteId: number) => void;
}

/** Vista "cards" del listado de notas. Grid 1/2/3 col (sm/lg/xl). Cada card
 *  muestra id + primera línea del body como título, segunda línea como
 *  descripción (si hay), y una fila meta con priority + recordatorio + chip
 *  de vencido. Comparte queryKey con `NotesTable` (TanStack dedupica). */
export function NotesCards({ filters, onSelectNote }: NotesCardsProps) {
  const params = useMemo(() => filtersToServerParams(filters), [filters]);
  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const [page, setPage] = useState<number>(1);
  useEffect(() => {
    setPage(1);
  }, [queryKey]);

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

  // Layout 3-filas: counter fijo arriba, grid scrolleable en el medio,
  // paginador anclado al pie (patrón consistente con PlansTable/PlansCards).
  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
        <p className="text-xs text-default-500">
          {total} nota{total === 1 ? "" : "s"}
          {totalPages > 1 && <> · pág. {page} de {totalPages}</>}
        </p>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {items.map((n) => (
            <NoteCard key={n.id} note={n} onSelect={onSelectNote} />
          ))}
        </div>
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

function NoteCard({
  note, onSelect,
}: {
  note: Note;
  onSelect: (id: number) => void;
}) {
  // Densidad media: fila 1 = id + prio chip; fila 2 = primera línea del body
  // como "título" con line-clamp-2; fila 3 = resto del body con line-clamp-3;
  // fila 4 = recordatorio + overdue.
  const title = formatNoteBodyPreview(note.body_md, 160);
  const rest = formatNoteBodyRest(note.body_md, 240);

  return (
    <button
      type="button"
      onClick={() => onSelect(note.id)}
      className={
        "flex flex-col gap-2.5 text-left "
        + "border border-divider rounded-md p-4 "
        + "hover:bg-default-100 focus-visible:outline-none "
        + "focus-visible:ring-2 focus-visible:ring-primary "
        + "transition-colors"
      }
      aria-label={`Abrir nota #${note.id}`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-xs text-default-600">#{note.id}</code>
        {note.priority && (
          <Chip size="sm" variant="flat" color={PRIORITY_COLOR[note.priority]}>
            {PLAN_PRIORITY_LABELS[note.priority]}
          </Chip>
        )}
        {note.is_overdue && (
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
      <p className="text-sm font-medium text-foreground line-clamp-2 break-words">
        {title || <span className="text-default-400 font-normal">(sin contenido)</span>}
      </p>
      {rest && (
        <p className="text-xs text-default-500 line-clamp-3 break-words">
          {rest}
        </p>
      )}
      <div className="flex items-center gap-1.5 flex-wrap mt-auto">
        {note.remind_at ? (
          <AppTooltip variant="action" title={note.remind_at}>
            <span className={
              "inline-flex items-center gap-1 text-xs "
              + (note.is_overdue
                ? "text-danger font-medium"
                : "text-default-600")
            }>
              <Clock size={12} />
              {formatDateTime(note.remind_at)}
            </span>
          </AppTooltip>
        ) : (
          <span className="text-default-400 text-xs">Sin recordatorio</span>
        )}
      </div>
    </button>
  );
}

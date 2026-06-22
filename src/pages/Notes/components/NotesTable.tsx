import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import {
  Table, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/table";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import { PLAN_PRIORITY_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { PLANS_TABLE_CLASS_NAMES } from "../../Plans/utils/tableClassNames";
import type { NotesFilters } from "../types/filters";
import { formatNoteBodyPreview } from "../utils/formatNoteBody";
import { PRIORITY_COLOR } from "../utils/noteChipColors";
import { filtersToServerParams } from "../utils/serializeFilters";

const HIDE_ON_SM = "hidden md:table-cell";
const HIDE_ON_MD = "hidden lg:table-cell";

export interface NotesTableProps {
  filters: NotesFilters;
  onSelectNote: (noteId: number) => void;
}

export function NotesTable({ filters, onSelectNote }: NotesTableProps) {
  const params = useMemo(() => filtersToServerParams(filters), [filters]);
  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getListarNotes", queryKey],
    queryFn: async () => (
      await mcp.get<Note[]>("/api/management/notes", { params })
    ).data,
    // Refetch automático moderado: las notes son personal-feed.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  // Filtros client-side autorizados (el endpoint de notes solo soporta
  // status + target_dev_id — CLAUDE.md regla 23):
  //  - priority: el server-side ignora el param silenciosamente.
  //  - q: el endpoint no expone full-text.
  const filtered = useMemo(() => {
    let arr = (data ?? []).filter(Boolean);
    if (filters.priority) {
      arr = arr.filter((n) => n.priority === filters.priority);
    }
    const q = filters.q.trim().toLowerCase();
    if (q) {
      arr = arr.filter((n) => n.body_md?.toLowerCase().includes(q));
    }
    return arr;
  }, [data, filters.priority, filters.q]);

  if (isLoading) return <Spinner size="sm" label="Cargando notas…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (filtered.length === 0) {
    return (
      <p className="text-default-500 mt-2">
        {filters.view === "archived"
          ? "No tenés notas archivadas que matcheen estos filtros."
          : "No tenés notas activas. Creá una con el botón \"Crear nota\"."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-default-500">
        {filtered.length} nota{filtered.length === 1 ? "" : "s"}
        {filters.q && data && data.length !== filtered.length && (
          <> · filtrado client-side de {data.length}</>
        )}
      </p>
      <div className="overflow-x-auto">
        <Table
          aria-label="Notas"
          removeWrapper
          classNames={PLANS_TABLE_CLASS_NAMES}
          selectionMode="single"
          onRowAction={(key) => onSelectNote(Number(key))}
        >
          <TableHeader>
            <TableColumn>#</TableColumn>
            <TableColumn className={HIDE_ON_SM}>Prio</TableColumn>
            <TableColumn>Contenido</TableColumn>
            <TableColumn className={HIDE_ON_MD}>Recordatorio</TableColumn>
            <TableColumn className={HIDE_ON_MD}>Creada</TableColumn>
          </TableHeader>
          <TableBody>
            {filtered.map((n) => (
              <TableRow key={n.id} className="cursor-pointer">
                <TableCell>
                  <code className="text-xs text-default-600">#{n.id}</code>
                </TableCell>
                <TableCell className={HIDE_ON_SM}>
                  {n.priority ? (
                    <Chip
                      size="sm"
                      variant="flat"
                      color={PRIORITY_COLOR[n.priority]}
                    >
                      {PLAN_PRIORITY_LABELS[n.priority]}
                    </Chip>
                  ) : (
                    <span className="text-default-400 text-xs">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-sm">
                      {formatNoteBodyPreview(n.body_md)}
                    </span>
                    {/* En mobile mostramos prio + overdue inline */}
                    <div className="flex md:hidden gap-1 mt-1">
                      {n.priority && (
                        <Chip
                          size="sm"
                          variant="flat"
                          color={PRIORITY_COLOR[n.priority]}
                        >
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
                </TableCell>
                <TableCell className={HIDE_ON_MD}>
                  {n.remind_at ? (
                    <div className="flex flex-col gap-1">
                      <Tooltip content={n.remind_at}>
                        <span className={
                          n.is_overdue
                            ? "text-xs text-danger font-medium"
                            : "text-xs text-default-600"
                        }>
                          {formatDateTime(n.remind_at)}
                        </span>
                      </Tooltip>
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
                  )}
                </TableCell>
                <TableCell className={HIDE_ON_MD}>
                  <span className="text-xs text-default-600">
                    {formatDateTime(n.created_at)}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

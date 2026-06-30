import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { CopyButton } from "../../../components/CopyButton";
import { MarkdownView } from "../../../components/MarkdownView";
import { NoteDetailHeader } from "./NoteDetailHeader";

// Regla 18: contenedor agnóstico. Header + body + footer slot.

export type NoteDetailFooterSlot =
  | ReactNode
  | ((note: Note) => ReactNode);

export interface NoteDetailProps {
  noteId: number;
  footerSlot?: NoteDetailFooterSlot;
}

export function NoteDetail({ noteId, footerSlot }: NoteDetailProps) {
  // GET /notes no devuelve un detail endpoint dedicado. Si el id existe en
  // el listado del caller, lo reutilizamos. Como fallback, refetcheamos la
  // lista filtrando por status para hidratarlo. Mientras tanto, mostramos
  // spinner.
  const { data, isLoading, error } = useQuery({
    queryKey: ["getNoteById", noteId],
    queryFn: async () => {
      // Sin endpoint específico de detail; el backend solo expone list.
      // Pedimos open + archived y matcheamos por id.
      const [openList, archivedList] = await Promise.all([
        mcp.get<Note[]>("/api/management/notes", {
          params: { status: "open" },
        }).then((r) => r.data ?? []),
        mcp.get<Note[]>("/api/management/notes", {
          params: { status: "archived" },
        }).then((r) => r.data ?? []),
      ]);
      const all = [...openList, ...archivedList];
      return all.find((n) => n?.id === noteId) ?? null;
    },
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <Spinner size="sm" label="Cargando nota…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="p-6">
        <ApiErrorMessage
          error={error ?? new Error("La nota no existe o no tenés acceso.")}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <div className="flex-shrink-0">
        <NoteDetailHeader note={data} />
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
        <div className="min-h-full space-y-3">
          {data.body_md.trim() ? (
            <>
              <div className="flex justify-end">
                <CopyButton
                  text={data.body_md}
                  label="Copiar body"
                  tooltip="Copiar el body markdown de la nota al portapapeles"
                />
              </div>
              <MarkdownView source={data.body_md} />
            </>
          ) : (
            <p className="text-default-500">
              Esta nota no tiene contenido.
            </p>
          )}
        </div>
      </main>

      {footerSlot && (
        <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
          {typeof footerSlot === "function" ? footerSlot(data) : footerSlot}
        </footer>
      )}
    </div>
  );
}

import { Button } from "@heroui/button";
import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { Textarea } from "@heroui/input";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ArrowUpRight, Check, StickyNote } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { mcp } from "../../../../api/managementClient";
import type { Note } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";

const NOTES_QK = ["profile-my-notes"] as const;

export function MyNotesCard() {
  const { me } = useWorkspace();
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");

  const notesQ = useQuery({
    queryKey: NOTES_QK,
    queryFn: async () => {
      const raw = await mcp.get<{ items?: Note[] } | Note[]>(
        "/api/management/notes",
        {
          params: {
            target_dev_id: me.id,
            status: "open",
            page: 1,
            page_size: 5,
          },
        },
      );
      const data: unknown = raw.data;
      if (Array.isArray(data)) return data;
      return (data as { items?: Note[] })?.items ?? [];
    },
    staleTime: 60_000,
  });

  const createM = useMutation({
    mutationFn: async (body_md: string) => {
      return (
        await mcp.post<Note>("/api/management/notes", { body_md })
      ).data;
    },
    onSuccess: () => {
      setDraft("");
      qc.invalidateQueries({ queryKey: NOTES_QK });
      qc.invalidateQueries({ queryKey: ["getListarNotes"] });
    },
  });

  const archiveM = useMutation({
    mutationFn: async (id: number) => {
      await mcp.patch(`/api/management/notes/${id}`, { status: "archived" });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: NOTES_QK });
      qc.invalidateQueries({ queryKey: ["getListarNotes"] });
    },
  });

  const notes = notesQ.data ?? [];

  return (
    <Card shadow="sm" className="flex flex-col min-h-[300px] xl:min-h-0 h-full">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <StickyNote size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Mis notas pendientes
          </h2>
          <Link
            to="/notes"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todas <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Recordatorios rápidos para vos. Prioridad y remind_at se editan
          desde <span className="text-foreground font-medium">/notes</span>.
        </p>
      </CardHeader>
      <CardBody className="gap-3 flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col gap-2">
          <Textarea
            label="Nueva nota"
            placeholder="Ej: revisar PR #1799 mañana a la mañana"
            minRows={2}
            value={draft}
            onValueChange={setDraft}
            isDisabled={createM.isPending}
          />
          {createM.error && <ApiErrorMessage error={createM.error} />}
          <div className="flex justify-end">
            <Button
              size="sm"
              color="primary"
              isLoading={createM.isPending}
              isDisabled={draft.trim().length === 0}
              onPress={() => createM.mutate(draft.trim())}
            >
              Guardar nota
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {notesQ.isLoading && (
            <div className="flex items-center gap-2 text-default-500">
              <Spinner size="sm" />
              <span className="text-sm">Cargando notas…</span>
            </div>
          )}
          {notesQ.error && <ApiErrorMessage error={notesQ.error} />}
          {!notesQ.isLoading && notes.length === 0 && (
            <p className="text-sm text-default-500">
              Sin notas abiertas. La bandeja está limpia.
            </p>
          )}
          {notes.map((n) => (
            <NoteRow
              key={n.id}
              note={n}
              onArchive={() => archiveM.mutate(n.id)}
              archiving={archiveM.isPending}
            />
          ))}
          {archiveM.error && <ApiErrorMessage error={archiveM.error} />}
        </div>
      </CardBody>
    </Card>
  );
}

function NoteRow({
  note,
  onArchive,
  archiving,
}: {
  note: Note;
  onArchive: () => void;
  archiving: boolean;
}) {
  const preview =
    note.body_md.length > 200
      ? note.body_md.slice(0, 200) + "…"
      : note.body_md;
  return (
    <div className="rounded-md border border-divider p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-foreground whitespace-pre-wrap break-words min-w-0 flex-1">
          {preview}
        </p>
        <Button
          size="sm"
          variant="light"
          isLoading={archiving}
          startContent={<Check size={14} />}
          onPress={onArchive}
        >
          Archivar
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 mt-1.5">
        {note.priority && (
          <Chip size="sm" variant="flat">
            {note.priority}
          </Chip>
        )}
        {note.is_overdue && (
          <Chip size="sm" color="danger" variant="flat">
            vencida
          </Chip>
        )}
        {note.remind_at && (
          <span className="text-[11px] text-default-500">
            recuerda: {formatShort(note.remind_at)}
          </span>
        )}
      </div>
    </div>
  );
}

function formatShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

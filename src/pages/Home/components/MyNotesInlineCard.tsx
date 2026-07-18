import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, StickyNote } from "lucide-react";
import { Link } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import type { Note } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

/** Notas abiertas del user, read-only (top 5). Para crear/archivar se va
 *  a `/notes` — este card es solo lectura dentro del dashboard. */
export function MyNotesInlineCard() {
  const { me } = useWorkspace();

  const q = useQuery({
    queryKey: ["home-my-notes", me.id],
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
      if (Array.isArray(data)) return data as Note[];
      return (data as { items?: Note[] })?.items ?? [];
    },
    staleTime: 60_000,
  });

  const notes = q.data ?? [];

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-[220px]">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <StickyNote size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Mis notas
          </h2>
          <Chip size="sm" variant="flat" className="ml-1">
            {notes.length}
          </Chip>
          <Link
            to="/notes"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todas <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Recordatorios abiertos. Top 5.
        </p>
      </CardHeader>
      <CardBody className="gap-1.5 flex-1 min-h-0 overflow-y-auto pt-0">
        {q.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Cargando notas…</span>
          </div>
        )}
        {q.error && <ApiErrorMessage error={q.error} />}
        {!q.isLoading && !q.error && notes.length === 0 && (
          <p className="text-sm text-default-500">
            Sin notas abiertas.
          </p>
        )}
        {notes.map((n) => (
          <NoteRow key={n.id} note={n} />
        ))}
      </CardBody>
    </Card>
  );
}

function NoteRow({ note }: { note: Note }) {
  const preview =
    note.body_md.length > 140
      ? note.body_md.slice(0, 140) + "…"
      : note.body_md;
  return (
    <div className="rounded-md border border-divider px-2.5 py-1.5">
      <p className="text-xs text-foreground whitespace-pre-wrap break-words">
        {preview}
      </p>
      <div className="flex flex-wrap items-center gap-1 mt-1">
        {note.priority && (
          <Chip size="sm" variant="flat" className="h-4">
            {note.priority}
          </Chip>
        )}
        {note.is_overdue && (
          <Chip size="sm" color="danger" variant="flat" className="h-4">
            vencida
          </Chip>
        )}
      </div>
    </div>
  );
}

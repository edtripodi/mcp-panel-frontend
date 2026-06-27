import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import { PLAN_PRIORITY_LABELS, NOTE_STATUS_LABELS } from "../../../api/labels";
import { mcp } from "../../../api/managementClient";
import type { LocalDev, Note } from "../../../api/types";
import { DevName } from "../../../components/DevName";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { PRIORITY_COLOR, STATUS_COLOR } from "../utils/noteChipColors";

export interface NoteDetailHeaderProps {
  note: Note;
}

export function NoteDetailHeader({ note }: NoteDetailHeaderProps) {
  // Resolver author_dev_id / target_dev_id → nombre cuando la respuesta
  // de notes no incluye los objetos expandidos. Shared cache con plans.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  return (
    <header className="px-4 md:px-6 py-4 border-b border-divider space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-xs text-default-500">#{note.id}</code>
        <Chip size="sm" variant="flat" color={STATUS_COLOR[note.status]}>
          {NOTE_STATUS_LABELS[note.status]}
        </Chip>
        {note.priority ? (
          <Chip
            size="sm"
            variant="bordered"
            color={PRIORITY_COLOR[note.priority]}
          >
            {PLAN_PRIORITY_LABELS[note.priority]}
          </Chip>
        ) : (
          <Chip size="sm" variant="bordered" color="default">
            Sin prioridad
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

      <dl className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-2 md:gap-4 text-xs">
        <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Recordatorio">
          <span>{note.remind_at ? formatDateTime(note.remind_at) : "Sin recordatorio"}</span>
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Creada">
          <span>{formatDateTime(note.created_at)}</span>
        </Field>
        {note.archived_at && (
          <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Archivada">
            <span>{formatDateTime(note.archived_at)}</span>
          </Field>
        )}
        <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Author">
          <DevName
            actor={note.author_dev}
            devId={note.author_dev_id}
            devsById={devsById}
            showSelfBadge
          />
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Target">
          <DevName
            actor={note.target_dev}
            devId={note.target_dev_id}
            devsById={devsById}
            showSelfBadge
          />
        </Field>
      </dl>
    </header>
  );
}

function Field({
  label, children, className,
}: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-default-400 mb-0.5">{label}</dt>
      <dd className="flex flex-wrap items-center gap-1 text-default-700">
        {children}
      </dd>
    </div>
  );
}

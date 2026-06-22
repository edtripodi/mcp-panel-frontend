import { Chip } from "@heroui/chip";
import { AlertTriangle } from "lucide-react";
import { PLAN_PRIORITY_LABELS, NOTE_STATUS_LABELS } from "../../../api/labels";
import type { Note } from "../../../api/types";
import { formatDateTime } from "../../Plans/utils/formatDateTime";
import { PRIORITY_COLOR, STATUS_COLOR } from "../utils/noteChipColors";

export interface NoteDetailHeaderProps {
  note: Note;
}

export function NoteDetailHeader({ note }: NoteDetailHeaderProps) {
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
          <span>
            {note.author_dev?.name ?? `dev #${note.author_dev_id}`}
            {note.author_dev?.is_self && (
              <Chip size="sm" variant="flat" color="primary" className="ml-1">
                vos
              </Chip>
            )}
          </span>
        </Field>
        <Field className="col-span-4 md:col-span-4 xl:col-span-4" label="Target">
          <span>
            {note.target_dev?.name ?? `dev #${note.target_dev_id}`}
            {note.target_dev?.is_self && (
              <Chip size="sm" variant="flat" color="primary" className="ml-1">
                vos
              </Chip>
            )}
          </span>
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

import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Target } from "lucide-react";
import { Link } from "react-router-dom";
import type { SprintLite } from "../../../../api/types";
import { useWorkspace } from "../../../../contexts/WorkspaceContext";

export function MySprintsProgressCard() {
  const { workspace } = useWorkspace();
  const sprints = workspace.active_sprints ?? [];

  return (
    <Card shadow="sm" className="flex flex-col min-h-[300px] xl:min-h-0 h-full">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <Target size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Sprints — avance temporal
          </h2>
          <Chip size="sm" variant="flat" className="ml-auto">
            {sprints.length}
          </Chip>
        </div>
        <p className="text-xs text-default-500">
          Barras de tiempo transcurrido entre inicio y fin del sprint. No mide
          trabajo hecho — mide reloj.
        </p>
      </CardHeader>
      <CardBody className="gap-3 flex-1 min-h-0 overflow-y-auto">
        {sprints.length === 0 ? (
          <p className="text-sm text-default-500">
            No sos miembro de sprints activos.
          </p>
        ) : (
          sprints.map((s) => <SprintProgressRow key={s.id} sprint={s} />)
        )}
      </CardBody>
    </Card>
  );
}

function SprintProgressRow({ sprint }: { sprint: SprintLite }) {
  const start = new Date(sprint.starts_at).getTime();
  const end = new Date(sprint.ends_at).getTime();
  const now = Date.now();
  const total = Math.max(1, end - start);
  const elapsed = Math.min(total, Math.max(0, now - start));
  const pct = Math.round((elapsed / total) * 100);
  const overdue = now > end;

  const colorClass = overdue
    ? "bg-danger"
    : pct >= 80
    ? "bg-warning"
    : "bg-primary";

  return (
    <div className="rounded-md border border-divider p-3">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <Link
            to={`/sprints`}
            className="text-sm font-medium text-foreground hover:text-primary hover:underline truncate block"
          >
            {sprint.title}
          </Link>
          <p className="text-xs text-default-500 truncate">
            {sprint.scope_type}: {sprint.scope_id}
          </p>
        </div>
        <Chip
          size="sm"
          color={overdue ? "danger" : pct >= 80 ? "warning" : "default"}
          variant="flat"
        >
          {overdue ? "vencido" : `${pct}%`}
        </Chip>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Avance temporal del sprint ${sprint.title}`}
        className="h-2 w-full rounded-full bg-default-100 overflow-hidden"
      >
        <div
          className={`h-full ${colorClass} transition-[width]`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px] text-default-400 mt-1.5">
        {formatRange(sprint.starts_at, sprint.ends_at)}
      </p>
    </div>
  );
}

function formatRange(startIso: string, endIso: string): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      timeZone: "America/Argentina/Buenos_Aires",
    });
  return `${fmt(startIso)} → ${fmt(endIso)}`;
}

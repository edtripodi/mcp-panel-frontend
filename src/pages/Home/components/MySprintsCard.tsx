import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { ArrowUpRight, Target } from "lucide-react";
import { Link } from "react-router-dom";
import type { SprintLite } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";

/** Barras de tiempo transcurrido en los sprints activos donde el user es
 *  miembro. Data desde `workspace.active_sprints` — ya cargada por el
 *  WorkspaceProvider global, sin fetch propio. */
export function MySprintsCard() {
  const { workspace } = useWorkspace();
  const sprints = (workspace.active_sprints ?? []).filter(Boolean);

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-[220px]">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <Target size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Mis sprints
          </h2>
          <Chip size="sm" variant="flat" className="ml-1">
            {sprints.length}
          </Chip>
          <Link
            to="/sprints"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Ver todos <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Avance temporal (no mide trabajo hecho — mide reloj).
        </p>
      </CardHeader>
      <CardBody className="gap-2 flex-1 min-h-0 overflow-y-auto pt-0">
        {sprints.length === 0 ? (
          <p className="text-sm text-default-500">
            No sos miembro de sprints activos.
          </p>
        ) : (
          sprints.map((s) => <SprintRow key={s.id} sprint={s} />)
        )}
      </CardBody>
    </Card>
  );
}

function SprintRow({ sprint }: { sprint: SprintLite }) {
  const start = new Date(sprint.starts_at).getTime();
  const end = new Date(sprint.ends_at).getTime();
  const now = Date.now();
  const total = Math.max(1, end - start);
  const elapsed = Math.min(total, Math.max(0, now - start));
  const pct = Math.round((elapsed / total) * 100);
  const overdue = now > end;

  const barClass = overdue
    ? "bg-danger"
    : pct >= 80
    ? "bg-warning"
    : "bg-primary";

  return (
    <div className="rounded-md border border-divider px-2.5 py-1.5">
      <div className="flex items-start justify-between gap-2 mb-1">
        <span
          className="text-xs font-medium text-foreground truncate"
          title={sprint.title}
        >
          {sprint.title}
        </span>
        <Chip
          size="sm"
          color={overdue ? "danger" : pct >= 80 ? "warning" : "default"}
          variant="flat"
          className="h-4 shrink-0"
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
        className="h-1.5 w-full rounded-full bg-default-100 overflow-hidden"
      >
        <div
          className={`h-full ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

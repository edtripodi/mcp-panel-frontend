import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import {
  ArrowUpRight,
  ClipboardList,
  Flame,
  Target,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { SprintLite } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { formatDeadline } from "../../Plans/utils/formatDeadline";

export function McpContextCard() {
  const { workspace } = useWorkspace();
  const teams = workspace.teams ?? [];
  const sprints = (workspace.active_sprints ?? []).slice(0, 3);
  const plansCount = workspace.assignments?.plans_count ?? 0;

  return (
    <Card shadow="sm">
      <CardHeader className="flex flex-col items-start gap-1">
        <h2 className="text-base font-semibold text-foreground">
          Contexto en el MCP
        </h2>
        <p className="text-xs text-default-500">
          Dónde participás y qué tenés abierto.
        </p>
      </CardHeader>
      <CardBody className="gap-4">
        <TeamsBlock teams={teams} />
        <SprintsBlock sprints={sprints} />
        <AssignmentsBlock plansCount={plansCount} />
      </CardBody>
    </Card>
  );
}

function TeamsBlock({
  teams,
}: {
  teams: { team_role_slug: string; scope_id: string }[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center gap-2">
        <Users size={16} className="text-default-500" />
        <p className="text-sm font-medium text-foreground">
          Memberships ({teams.length})
        </p>
        <Link
          to="/teams"
          className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Ver equipos <ArrowUpRight size={12} />
        </Link>
      </header>
      {teams.length === 0 ? (
        <p className="text-xs text-default-400">
          Sin memberships. Un tech_lead te tiene que sumar a un team.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {teams.map((t, i) => (
            <Chip
              key={`${t.team_role_slug}:${t.scope_id}:${i}`}
              size="sm"
              variant="flat"
              className="max-w-full"
            >
              <span className="font-medium">{t.team_role_slug}</span>
              <span className="text-default-500"> · {t.scope_id}</span>
            </Chip>
          ))}
        </div>
      )}
    </section>
  );
}

function SprintsBlock({ sprints }: { sprints: SprintLite[] }) {
  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center gap-2">
        <Target size={16} className="text-default-500" />
        <p className="text-sm font-medium text-foreground">
          Sprints activos
        </p>
        <Link
          to="/sprints"
          className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Ver todos <ArrowUpRight size={12} />
        </Link>
      </header>
      {sprints.length === 0 ? (
        <p className="text-xs text-default-400">
          No sos miembro de ningún sprint activo.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sprints.map((s) => (
            <SprintRow key={s.id} sprint={s} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SprintRow({ sprint }: { sprint: SprintLite }) {
  const remaining = daysRemaining(sprint.ends_at);
  return (
    <li className="rounded-md border border-divider p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">
            {sprint.title}
          </p>
          <p className="text-xs text-default-500 truncate">
            {sprint.scope_type}: {sprint.scope_id} · owner {sprint.owner?.name ?? "—"}
          </p>
        </div>
        <RemainingChip days={remaining} endsAt={sprint.ends_at} />
      </div>
    </li>
  );
}

function RemainingChip({ days, endsAt }: { days: number; endsAt: string }) {
  if (days < 0) {
    return (
      <Chip size="sm" color="danger" variant="flat" title={formatDeadline(endsAt)}>
        vencido
      </Chip>
    );
  }
  if (days <= 3) {
    return (
      <Chip size="sm" color="warning" variant="flat" title={formatDeadline(endsAt)}>
        <Flame size={11} className="inline mr-0.5" />
        {days === 0 ? "hoy" : `${days} día${days === 1 ? "" : "s"}`}
      </Chip>
    );
  }
  return (
    <Chip size="sm" variant="flat" title={formatDeadline(endsAt)}>
      {days} días
    </Chip>
  );
}

function AssignmentsBlock({ plansCount }: { plansCount: number }) {
  return (
    <section className="flex flex-col gap-2">
      <header className="flex items-center gap-2">
        <ClipboardList size={16} className="text-default-500" />
        <p className="text-sm font-medium text-foreground">Assignments abiertos</p>
      </header>
      <div className="rounded-md border border-divider p-3 flex items-center justify-between">
        <div>
          <p className="text-2xl font-semibold text-foreground">{plansCount}</p>
          <p className="text-xs text-default-500">
            {plansCount === 1 ? "plan asignado a vos" : "planes asignados a vos"}
          </p>
        </div>
        <Link
          to="/plans?mine=1"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Abrir <ArrowUpRight size={14} />
        </Link>
      </div>
    </section>
  );
}

function daysRemaining(endsAt: string): number {
  const now = Date.now();
  const end = new Date(endsAt).getTime();
  return Math.ceil((end - now) / (1000 * 60 * 60 * 24));
}

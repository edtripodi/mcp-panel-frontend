import { Fragment, type ReactNode } from "react";
import { formatDateTime } from "../pages/Plans/utils/formatDateTime";

/** Renderiza CUALQUIER objeto JSON como tabla `<dl>` clave/valor. Nunca
 *  devuelve JSON crudo. Humaniza claves snake_case y formatea valores según
 *  el tipo (fechas ISO, SHAs, booleanos, números, objetos/arrays anidados).
 *  Pensado como fallback amigable de payloads desconocidos en timelines de
 *  PlanEvent / SprintEvent / AuditEntry. */
export function FriendlyPayloadTable({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  const entries = Object.entries(payload).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) return null;
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 mt-2 text-xs bg-default-50 rounded p-2">
      {entries.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-default-500">{humanizeKey(k)}</dt>
          <dd className="text-default-700 break-words min-w-0">
            <PayloadValue value={v} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

const KEY_OVERRIDES: Record<string, string> = {
  team_role_slug: "Equipo",
  assigned_team_role_slug: "Equipo asignado",
  commit_sha: "Commit",
  fix_job_id: "Fix job",
  plan_id: "Plan",
  plan_title: "Título del plan",
  parent_plan_id: "Plan padre",
  parent_sprint_id: "Sprint padre",
  sprint_id: "Sprint",
  sprint_slug: "Slug del sprint",
  body_md: "Cuerpo",
  response_md: "Respuesta",
  summary_md: "Resumen",
  goal_md: "Objetivo",
  closed_reason_md: "Motivo de cierre",
  reason: "Motivo",
  from: "Desde",
  to: "Hacia",
  from_kind: "Tipo anterior",
  to_kind: "Nuevo tipo",
  from_status: "Estado anterior",
  to_status: "Nuevo estado",
  new_kind: "Nuevo tipo",
  old_kind: "Tipo anterior",
  previous_kind: "Tipo anterior",
  original_kind: "Tipo original",
  classification: "Clasificación",
  service_slug: "Servicio",
  requeued_autofix: "Reencolado al auto-fixer",
  title: "Título",
  priority: "Prioridad",
  status: "Estado",
  kind: "Tipo",
  branch: "Branch",
  commit: "Commit",
  target_dev_id: "Dev destino",
  actor_dev_id: "Actor",
  owner_dev_id: "Dueño",
  owner_team_role_slug: "Equipo dueño",
  scope_type: "Tipo de scope",
  scope_id: "Scope",
  deadline_at: "Deadline",
  starts_at: "Empieza",
  ends_at: "Termina",
  closed_at: "Cerrado",
  cancelled_at: "Cancelado",
  created_at: "Creado",
  updated_at: "Actualizado",
  expires_at: "Expira",
  changed_fields: "Campos cambiados",
  before: "Antes",
  after: "Después",
  allow_direct_plan_link: "Permite linkeo directo",
};

export function humanizeKey(k: string): string {
  if (KEY_OVERRIDES[k]) return KEY_OVERRIDES[k];
  return k
    .split("_")
    .map((w) => (w.length === 0 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

export function PayloadValue({ value }: { value: unknown }): ReactNode {
  if (value === null || value === undefined || value === "") {
    return <span className="text-default-400">Sin dato</span>;
  }
  if (typeof value === "boolean") {
    return <span>{value ? "Sí" : "No"}</span>;
  }
  if (typeof value === "number") {
    return <span>{NUM_FORMATTER.format(value)}</span>;
  }
  if (typeof value === "string") {
    if (isIsoDateTime(value)) return <span>{formatDateTime(value)}</span>;
    if (looksLikeSha(value)) return <code>{value.slice(0, 12)}</code>;
    if (value.includes("\n") || value.length > 80) {
      return <span className="whitespace-pre-wrap">{value}</span>;
    }
    return <span>{value}</span>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-default-400">Vacío</span>;
    return (
      <ul className="list-disc pl-4 space-y-0.5">
        {value.map((v, i) => (
          <li key={i}>
            <PayloadValue value={v} />
          </li>
        ))}
      </ul>
    );
  }
  if (typeof value === "object") {
    const nested = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== null && v !== undefined && v !== "",
    );
    if (nested.length === 0) return <span className="text-default-400">Vacío</span>;
    return (
      <dl className="grid grid-cols-[max-content_1fr] gap-x-2 gap-y-0.5">
        {nested.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-default-500">{humanizeKey(k)}</dt>
            <dd>
              <PayloadValue value={v} />
            </dd>
          </Fragment>
        ))}
      </dl>
    );
  }
  return <span>{String(value)}</span>;
}

function isIsoDateTime(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}|$)/.test(s);
}

function looksLikeSha(s: string): boolean {
  return /^[a-f0-9]{7,40}$/i.test(s);
}

const NUM_FORMATTER = new Intl.NumberFormat("es-AR");

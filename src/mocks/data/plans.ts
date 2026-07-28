// Plans, bugs, feature requests, directivas y tasks — la entidad central del
// panel. De acá cuelgan: los listados de /plans, /bugs, /feature-requests,
// /directives, los resúmenes agregados, el audit log por plan, las progress
// entries y la trazabilidad con el pipeline.

import type {
  PlanActor,
  PlanEvent,
  PlanFull,
  PlanKind,
  PlanPriority,
  PlanStatus,
  ProgressEntry,
  ScopeType,
} from "../../api/types";
import {
  BOT_DEV_ID,
  CURRENT_DEV_ID,
  devById,
  humanDevIds,
  scopes,
  teamSlugs,
} from "./catalog";
import {
  DAY,
  HOUR,
  chance,
  fakeSha,
  int,
  isoAgo,
  isoAt,
  makeSeq,
  pick,
  rng,
} from "./rng";

export function actor(devId: number): PlanActor {
  const d = devById(devId);
  return {
    id: devId,
    name: d?.name ?? `Dev #${devId}`,
    email: d?.email ?? `dev${devId}@example.test`,
    is_self: devId === CURRENT_DEV_ID,
  };
}

// ---- Vocabulario de títulos por kind ------------------------------------

const BUG_TITLES = [
  "El listado paginado repite la última fila al cambiar de página",
  "Timeout al exportar el reporte mensual completo",
  "El filtro por fecha ignora la zona horaria del usuario",
  "Se pierde el foco del input de búsqueda al tipear rápido",
  "El total del carrito no recalcula al quitar un ítem",
  "500 al pedir el detalle de una orden cancelada",
  "El webhook de pagos reintenta indefinidamente ante un 4xx",
  "Los adjuntos mayores a 5 MB fallan sin mensaje de error",
  "El selector de sucursal queda vacío tras refrescar",
  "Race condition al guardar dos veces el mismo formulario",
  "El badge de notificaciones no baja a cero al leerlas",
  "Caracteres acentuados rotos en el CSV exportado",
];

const FEATURE_TITLES = [
  "Exportar el listado filtrado a XLSX",
  "Búsqueda full-text sobre el catálogo de productos",
  "Notificaciones push para cambios de estado de la orden",
  "Historial de cambios por entidad con diff visual",
  "Modo oscuro persistido por usuario",
  "Bulk edit de precios desde la grilla",
  "Reintento manual de webhooks fallidos",
  "Dashboard de métricas por sucursal",
  "Integración con el proveedor de facturación electrónica",
  "Filtros guardados como vistas reutilizables",
];

const PLAN_TITLES = [
  "Migrar la capa de persistencia a conexiones asíncronas",
  "Unificar el manejo de errores de la API pública",
  "Reescribir el módulo de reportes con agregados precomputados",
  "Endurecer el rate limiting del endpoint de login",
  "Separar el worker de notificaciones del proceso web",
  "Normalizar los timestamps a UTC en toda la base",
];

const TASK_TITLES = [
  "Agregar índice compuesto sobre (tenant_id, created_at)",
  "Subir la cobertura de tests del módulo de precios",
  "Documentar el contrato del endpoint de búsqueda",
  "Limpiar feature flags muertos del release anterior",
  "Parametrizar el timeout del cliente HTTP interno",
  "Rotar las credenciales del entorno de sandbox",
];

const DIRECTIVE_TITLES = [
  "Toda mutation nueva debe exponer error estructurado",
  "Prohibido leer el token desde localStorage fuera del helper",
  "Los listados server-side no pueden filtrar en cliente",
  "Cada tabla scrolleable lleva header sticky",
  "Las fechas viajan en ISO-8601 UTC, sin excepción",
];

const TITLES: Record<PlanKind, string[]> = {
  bug: BUG_TITLES,
  feature_request: FEATURE_TITLES,
  plan: PLAN_TITLES,
  task: TASK_TITLES,
  directive: DIRECTIVE_TITLES,
};

const BODY_TEMPLATES: Record<PlanKind, (title: string) => string> = {
  bug: (t) => `## Qué pasa

${t}.

## Cómo reproducirlo

1. Entrar al listado con más de una página de resultados.
2. Aplicar un filtro que reduzca el total.
3. Avanzar de página.

## Qué se espera

Que el conjunto de resultados sea consistente entre páginas.

## Qué pasa en su lugar

Se observa la inconsistencia descrita arriba de forma reproducible.`,
  feature_request: (t) => `## Problema / valor

${t}.

Hoy el flujo requiere pasos manuales que no dejan trazabilidad.

## Criterios de aceptación

- [ ] La acción está disponible desde la vista principal.
- [ ] El resultado queda registrado en el audit log.
- [ ] Hay feedback visible de éxito y de error.`,
  plan: (t) => `## Objetivo

${t}.

## Alcance

Se toca la capa de datos y los servicios que la consumen. No se modifica el
contrato público de la API en esta etapa.

## Fases

1. Relevamiento y medición de la línea de base.
2. Implementación incremental detrás de un flag.
3. Corte y limpieza del código viejo.`,
  task: (t) => `${t}.

Tarea acotada, sin impacto en el contrato público. Se puede tomar y cerrar en
una sola sesión de trabajo.`,
  directive: (t) => `## Regla

${t}.

## Motivo

Se detectaron desvíos que costaron horas de debugging. La regla se aplica a
partir de ahora sobre código nuevo; el existente se migra oportunistamente.

## Cómo verificarla

Revisar en el code review que la regla se cumpla antes de aprobar.`,
};

const STATUS_BY_KIND: Record<PlanKind, PlanStatus[]> = {
  bug: ["open", "triaging", "in_progress", "ready_review", "need_human", "fixed", "done", "cancelled"],
  feature_request: ["draft", "open", "triaging", "in_progress", "ready_review", "answered", "done"],
  plan: ["open", "in_progress", "done", "cancelled"],
  task: ["open", "in_progress", "done"],
  directive: ["open", "done"],
};

const PRIORITIES: PlanPriority[] = ["low", "med", "high", "critical"];

const TERMINAL: PlanStatus[] = ["done", "fixed", "cancelled", "answered"];

export function isTerminal(status: PlanStatus): boolean {
  return TERMINAL.includes(status);
}

// ---- Generación ----------------------------------------------------------

export const planSeq = makeSeq(2000);
export const planEventSeq = makeSeq(60000);
export const progressSeq = makeSeq(80000);

/** Eventos del audit log por plan_id. */
export const planEvents = new Map<number, PlanEvent[]>();
/** Progress entries por plan_id. */
export const planProgress = new Map<number, ProgressEntry[]>();

function makeEvents(plan: PlanFull): PlanEvent[] {
  const out: PlanEvent[] = [];
  const createdMs = Date.parse(plan.created_at);
  const push = (kind: string, at: number, payload: Record<string, unknown> | null, actorId: number | null, target: number | null = null) => {
    out.push({
      id: planEventSeq(),
      kind,
      actor_dev_id: actorId,
      target_dev_id: target,
      payload_json: payload,
      created_at: new Date(at).toISOString(),
    });
  };

  push("created", createdMs, { kind: plan.kind, title: plan.title }, plan.author_dev_id);

  if (plan.priority) {
    push("priority_changed", createdMs + 20 * 60_000, { from: null, to: plan.priority }, plan.author_dev_id);
  }
  if (plan.assigned_dev_id) {
    push("assigned", createdMs + HOUR, { assignee_dev_id: plan.assigned_dev_id }, plan.author_dev_id, plan.assigned_dev_id);
  }
  if (plan.status === "in_progress" || isTerminal(plan.status)) {
    push("started_work", createdMs + 3 * HOUR, null, plan.assigned_dev_id ?? plan.author_dev_id);
  }
  if (plan.kind === "bug" && chance(0.4)) {
    push("triage_ai", createdMs + 40 * 60_000, { classification: pick(["bug", "acceptable_mod", "complex"]) }, null);
  }
  if (plan.deadline_at) {
    push("deadline_changed", createdMs + 2 * HOUR, { to: plan.deadline_at }, plan.author_dev_id);
  }
  if (isTerminal(plan.status)) {
    const at = Date.parse(plan.updated_at);
    if (plan.status === "fixed") {
      push("fixed", at, { commit_sha: fakeSha() }, plan.assigned_dev_id ?? BOT_DEV_ID);
    } else {
      push("status_changed", at, { from: "in_progress", to: plan.status }, plan.assigned_dev_id ?? plan.author_dev_id);
    }
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function makeProgress(plan: PlanFull): ProgressEntry[] {
  if (chance(0.35)) return [];
  const n = int(1, 3);
  const out: ProgressEntry[] = [];
  const createdMs = Date.parse(plan.created_at);
  for (let i = 0; i < n; i++) {
    const byBot = plan.kind === "bug" && chance(0.35);
    const authorId = byBot
      ? BOT_DEV_ID
      : plan.assigned_dev_id ?? plan.author_dev_id;
    const hasCommit = chance(0.6);
    out.push({
      id: progressSeq(),
      body_md: byBot
        ? `Corrida automática ${i + 1}: se aplicó el fix candidato y se corrieron los validadores. Resultado: ${pick(["todos en verde", "V1 en verde, V2 pendiente", "requiere revisión humana"])}.`
        : pick([
            "Reproducido en sandbox. El problema aparece sólo con el filtro aplicado.",
            "Avance: refactor de la capa de datos terminado, falta ajustar los tests.",
            "Bloqueado esperando definición de producto sobre el caso borde.",
            "Listo para revisión. Se agregó cobertura para el caso reportado.",
          ]),
      visibility: chance(0.75) ? "public" : "internal",
      author_dev_id: authorId,
      git_branch: hasCommit ? `${plan.kind === "bug" ? "fix" : "feat"}/${plan.id}-${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}` : null,
      git_head_sha: hasCommit ? fakeSha() : null,
      created_at: new Date(createdMs + (i + 1) * int(4, 30) * HOUR).toISOString(),
    });
  }
  return out;
}

function bodyPreview(bodyMd: string): string {
  const flat = bodyMd
    .replace(/^#+\s*/gm, "")
    .replace(/[*_`>[\]-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > 200 ? `${flat.slice(0, 197)}…` : flat;
}

function makePlan(kind: PlanKind, idx: number, parentId: number | null): PlanFull {
  const id = planSeq();
  const titles = TITLES[kind];
  const title = `${titles[idx % titles.length]}${idx >= titles.length ? ` (${Math.floor(idx / titles.length) + 1})` : ""}`;
  const scope = pick(scopes);
  const status = pick(STATUS_BY_KIND[kind]);
  const authorId = pick(humanDevIds);
  const assigned = isTerminal(status) || status === "in_progress" || chance(0.55)
    ? pick(humanDevIds)
    : null;
  const createdMs = -int(1, 120) * DAY;
  const updatedMs = createdMs + int(1, 40) * DAY;
  const bodyMd = BODY_TEMPLATES[kind](title);
  const hasDeadline = chance(0.45);

  const plan: PlanFull = {
    id,
    kind,
    scope_type: scope.scope_type as ScopeType,
    scope_id: scope.scope_id,
    title,
    status,
    priority: kind === "directive" ? null : chance(0.85) ? pick(PRIORITIES) : null,
    deadline_at: hasDeadline ? isoAt(int(-20, 30) * DAY) : null,
    author_dev_id: authorId,
    author: actor(authorId),
    assigned_dev_id: assigned,
    assignee: assigned ? actor(assigned) : null,
    assigned_team_role_slug: !assigned && chance(0.4) ? pick(teamSlugs) : null,
    git_branch: chance(0.4) ? `${kind === "bug" ? "fix" : "feat"}/${id}` : null,
    parent_plan_id: parentId,
    sprint_id: null,
    created_at: isoAt(createdMs),
    updated_at: isoAt(Math.min(updatedMs, -HOUR)),
    body_md: bodyMd,
    body_preview: bodyPreview(bodyMd),
    children: [],
    progress: [],
    pipeline: null,
  };

  return plan;
}

const KIND_COUNTS: Array<[PlanKind, number]> = [
  ["bug", 22],
  ["feature_request", 16],
  ["plan", 10],
  ["task", 12],
  ["directive", 6],
];

export const plans: PlanFull[] = [];

for (const [kind, count] of KIND_COUNTS) {
  for (let i = 0; i < count; i++) {
    plans.push(makePlan(kind, i, null));
  }
}

// Sub-planes: algunos `plan` reciben `task` hijas para poblar el tab de
// subplanes y el grouping por parent.
const parents = plans.filter((p) => p.kind === "plan").slice(0, 5);
for (const parent of parents) {
  const nChildren = int(1, 3);
  for (let i = 0; i < nChildren; i++) {
    const child = makePlan("task", plans.length + i, parent.id);
    child.scope_type = parent.scope_type;
    child.scope_id = parent.scope_id;
    plans.push(child);
    parent.children.push(child);
  }
}

// Asegurar cobertura del caller: algunos plans asignados a "mí", en varios
// estados, para que las vistas `mine_*` y el badge de assignments no queden
// vacías.
plans.slice(0, 9).forEach((p, i) => {
  p.assigned_dev_id = CURRENT_DEV_ID;
  p.assignee = actor(CURRENT_DEV_ID);
  p.assigned_team_role_slug = null;
  if (i < 4) p.status = i % 2 === 0 ? "in_progress" : "open";
});
plans.slice(9, 14).forEach((p) => {
  p.author_dev_id = CURRENT_DEV_ID;
  p.author = actor(CURRENT_DEV_ID);
});

// Un par de bugs vencidos, para que el chip "overdue" tenga qué mostrar.
plans
  .filter((p) => p.kind === "bug" && !isTerminal(p.status))
  .slice(0, 3)
  .forEach((p) => {
    p.deadline_at = isoAgo(int(2, 10) * DAY);
  });

// Eventos y progress para todos.
for (const plan of plans) {
  planEvents.set(plan.id, makeEvents(plan));
  const progress = makeProgress(plan);
  planProgress.set(plan.id, progress);
  plan.progress = progress;
}

export function planById(id: number): PlanFull | undefined {
  return plans.find((p) => p.id === id);
}

/** Recalcula `children` a partir de `parent_plan_id` (las mutations pueden
 *  crear planes nuevos con padre). */
export function childrenOf(id: number): PlanFull[] {
  return plans.filter((p) => p.parent_plan_id === id);
}

/** Lite projection — lo que devuelven los listados. */
export function toLite(plan: PlanFull) {
  const {
    body_md: _body,
    children: _children,
    progress: _progress,
    ...lite
  } = plan;
  return lite;
}

/** Marca de tiempo de "última actividad", para ordenar feeds. */
export function planTouched(plan: PlanFull): number {
  return Date.parse(plan.updated_at);
}

/** Devuelve todos los progress entries del dataset, aplanados. Lo usan el
 *  feed de actividad y el heatmap. */
export function allProgress(): Array<ProgressEntry & { plan: PlanFull }> {
  const out: Array<ProgressEntry & { plan: PlanFull }> = [];
  for (const plan of plans) {
    for (const p of planProgress.get(plan.id) ?? []) out.push({ ...p, plan });
  }
  return out;
}

/** Todos los eventos del dataset con su plan, aplanados. */
export function allPlanEvents(): Array<PlanEvent & { plan: PlanFull }> {
  const out: Array<PlanEvent & { plan: PlanFull }> = [];
  for (const plan of plans) {
    for (const e of planEvents.get(plan.id) ?? []) out.push({ ...e, plan });
  }
  return out;
}

/** Fabrica un progress entry nuevo (lo usan las mutations de log de avance). */
export function addProgress(
  planId: number,
  body: string,
  authorId: number,
  visibility: "public" | "internal" = "public",
): ProgressEntry {
  const entry: ProgressEntry = {
    id: progressSeq(),
    body_md: body,
    visibility,
    author_dev_id: authorId,
    git_branch: null,
    git_head_sha: null,
    created_at: new Date().toISOString(),
  };
  const list = planProgress.get(planId) ?? [];
  list.push(entry);
  planProgress.set(planId, list);
  const plan = planById(planId);
  if (plan) plan.progress = list;
  return entry;
}

/** Agrega un evento al audit log de un plan. */
export function addPlanEvent(
  planId: number,
  kind: string,
  actorId: number | null,
  payload: Record<string, unknown> | null = null,
  targetDevId: number | null = null,
): PlanEvent {
  const ev: PlanEvent = {
    id: planEventSeq(),
    kind,
    actor_dev_id: actorId,
    target_dev_id: targetDevId,
    payload_json: payload,
    created_at: new Date().toISOString(),
  };
  const list = planEvents.get(planId) ?? [];
  list.push(ev);
  planEvents.set(planId, list);
  return ev;
}

export { rng };

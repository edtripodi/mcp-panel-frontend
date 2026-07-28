// Entidades de trabajo que no son plans: ideas, notas, sprints, grants y el
// audit log administrativo.

import type {
  AuditEntry,
  Grant,
  IdeaFull,
  IdeaStatus,
  Note,
  PlanPriority,
  ScopeType,
  SprintLite,
} from "../../api/types";
import {
  CURRENT_DEV_ID,
  capabilitySlugs,
  fpSlugs,
  humanDevIds,
  scopes,
  teamSlugs,
} from "./catalog";
import { actor, plans } from "./plans";
import {
  DAY,
  HOUR,
  chance,
  int,
  isoAgo,
  isoAt,
  makeSeq,
  pick,
  sample,
} from "./rng";

const PRIORITIES: PlanPriority[] = ["low", "med", "high", "critical"];

// ---- Ideas ---------------------------------------------------------------

export const ideaSeq = makeSeq(3000);

const IDEA_TITLES = [
  "Panel de autogestión para clientes mayoristas",
  "Alertas configurables por umbral de stock",
  "Checkout en un paso para compras recurrentes",
  "Comparador de precios entre sucursales",
  "Firma digital de remitos desde el celular",
  "Reporte de rentabilidad por línea de producto",
  "Chat de soporte embebido en el portal",
  "Programación de envíos por franja horaria",
  "Catálogo offline para vendedores en ruta",
  "Conciliación automática de pagos bancarios",
];

const IDEA_STATUSES: IdeaStatus[] = [
  "raw", "raw", "triaging", "promoted", "discarded", "duplicate",
];

export const ideas: IdeaFull[] = IDEA_TITLES.map((title, i) => {
  const id = ideaSeq();
  const status = IDEA_STATUSES[i % IDEA_STATUSES.length];
  const submittedBy = pick(humanDevIds);
  const created = -int(3, 90) * DAY;

  return {
    id,
    fe_project_slug: pick(fpSlugs),
    title,
    status,
    priority: chance(0.8) ? pick(PRIORITIES) : null,
    client_ref: chance(0.6) ? `CLI-${int(1000, 9999)}` : null,
    demand: chance(0.7)
      ? pick(["3 clientes lo pidieron este mes", "Pedido recurrente del canal mayorista", "Bloquea la renovación de un contrato"])
      : null,
    owner_team_role_slug: chance(0.7) ? pick(teamSlugs) : null,
    submitted_by_dev_id: submittedBy,
    submitted_by: actor(submittedBy),
    what: `${title}. Se busca resolverlo sin agregar pasos manuales al flujo actual.`,
    who_and_goal: "Como operador comercial quiero resolver el pedido en una sola pantalla para no depender de soporte.",
    pain_today: "Hoy se resuelve por planilla y correo, sin trazabilidad ni control de versiones.",
    example: "Un cliente pide el estado de 40 pedidos y hay que armar el reporte a mano.",
    commercial_urgency: pick(["alta", "media", "baja"]),
    screen_hint: pick(["Listado principal", "Detalle de la orden", "Nueva vista dedicada"]),
    created_at: isoAt(created),
    updated_at: isoAt(created + int(1, 20) * DAY),
    duplicate_of_id: status === "duplicate" ? 3001 : null,
    events: [
      {
        id: 1,
        kind: "created",
        actor_dev_id: submittedBy,
        actor: actor(submittedBy),
        payload_json: { title },
        created_at: isoAt(created),
      },
      ...(status !== "raw"
        ? [
            {
              id: 2,
              kind: "status_changed" as const,
              actor_dev_id: CURRENT_DEV_ID,
              actor: actor(CURRENT_DEV_ID),
              payload_json: { from: "raw", to: status },
              created_at: isoAt(created + 2 * DAY),
            },
          ]
        : []),
    ],
    features: status === "promoted"
      ? sample(plans.filter((p) => p.kind === "feature_request"), 2).map((p) => ({
          id: p.id,
          scope_type: p.scope_type,
          scope_id: p.scope_id,
          title: p.title,
          status: p.status,
          acceptance_criteria: [
            "La acción está disponible desde la vista principal.",
            "El resultado queda registrado en el audit log.",
          ],
          depends_on: null,
        }))
      : [],
  } satisfies IdeaFull;
});

export function ideaById(id: number): IdeaFull | undefined {
  return ideas.find((i) => i.id === id);
}

// ---- Notes ---------------------------------------------------------------

export const noteSeq = makeSeq(4000);

const NOTE_BODIES = [
  "Revisar el índice compuesto antes del release del viernes.",
  "Pendiente: confirmar con producto el caso borde del filtro por fecha.",
  "Avisar al equipo de QA que el sandbox de catálogo quedó libre.",
  "Rotar el token del registry antes de fin de mes.",
  "Seguimiento del bug del checkout: esperando repro del cliente.",
  "Preparar el resumen del sprint para la retro del lunes.",
  "Chequear por qué el worker de notificaciones reintenta de más.",
  "Documentar el contrato del endpoint de búsqueda full-text.",
  "Coordinar la ventana de deploy con el equipo de infraestructura.",
];

export const notes: Note[] = NOTE_BODIES.map((body, i) => {
  const id = noteSeq();
  const targetDev = i < 6 ? CURRENT_DEV_ID : pick(humanDevIds);
  const authorDev = i % 3 === 0 ? CURRENT_DEV_ID : pick(humanDevIds);
  const status = i % 5 === 4 ? "archived" : "open";
  const created = -int(1, 40) * DAY;
  const remind = chance(0.6) ? isoAt(created + int(2, 30) * DAY) : null;

  return {
    id,
    body_md: body,
    priority: chance(0.7) ? pick(PRIORITIES) : null,
    status,
    target_dev_id: targetDev,
    target_dev: actor(targetDev),
    author_dev_id: authorDev,
    author_dev: actor(authorDev),
    remind_at: remind,
    is_overdue: remind !== null && Date.parse(remind) < Date.now() && status === "open",
    created_at: isoAt(created),
    archived_at: status === "archived" ? isoAt(created + 10 * DAY) : null,
  } satisfies Note;
});

export function noteById(id: number): Note | undefined {
  return notes.find((n) => n.id === id);
}

// ---- Sprints -------------------------------------------------------------

export const sprintSeq = makeSeq(700);

interface SprintSeed extends SprintLite {
  plan_ids: number[];
}

function makeSprint(
  idx: number,
  title: string,
  status: SprintLite["status"],
  startOffsetDays: number,
  lengthDays: number,
): SprintSeed {
  const id = sprintSeq();
  const ownerId = pick(humanDevIds);
  const scope = pick(scopes);
  const starts = isoAt(startOffsetDays * DAY);
  const ends = isoAt((startOffsetDays + lengthDays) * DAY);
  return {
    id,
    slug: `sprint-${40 + idx}`,
    title,
    goal_md: `## Objetivo\n\n${title}. Cerrar los ítems comprometidos sin arrastrar deuda al sprint siguiente.`,
    parent_sprint_id: null,
    owner_dev_id: ownerId,
    owner: actor(ownerId),
    owner_team_role_slug: pick(teamSlugs),
    scope_type: scope.scope_type as ScopeType,
    scope_id: scope.scope_id,
    starts_at: starts,
    ends_at: ends,
    status,
    allow_direct_plan_link: chance(0.6),
    closed_reason_md: status === "closed" ? "Objetivo cumplido; los ítems abiertos pasan al siguiente." : null,
    created_at: isoAt((startOffsetDays - 3) * DAY),
    closed_at: status === "closed" ? ends : null,
    plan_ids: [],
  };
}

export const sprints: SprintSeed[] = [
  makeSprint(0, "Estabilizar el listado paginado", "closed", -42, 14),
  makeSprint(1, "Reducir el tiempo de respuesta del catálogo", "closed", -28, 14),
  makeSprint(2, "Pipeline de features end-to-end", "active", -7, 14),
  makeSprint(3, "Observabilidad del sandbox", "active", -3, 21),
  makeSprint(4, "Hardening de autenticación", "active", 7, 14),
];

// Repartir plans entre sprints activos, para que el gantt y el detalle tengan
// contenido.
plans.slice(0, 26).forEach((plan, i) => {
  const sprint = sprints[i % sprints.length];
  plan.sprint_id = sprint.id;
  sprint.plan_ids.push(plan.id);
});

export function sprintByRef(ref: string): SprintSeed | undefined {
  const asNum = Number(ref);
  return sprints.find((s) => s.slug === ref || (Number.isFinite(asNum) && s.id === asNum));
}

/** Sprints activos del caller — lo consume el bootstrap de `/me/workspace`. */
export function activeSprints(): SprintLite[] {
  return sprints
    .filter((s) => s.status === "active")
    .map(({ plan_ids: _ignored, ...rest }) => rest);
}

// ---- Grants --------------------------------------------------------------

export const grantSeq = makeSeq(900);

export const grants: Grant[] = Array.from({ length: 14 }, (_, i) => {
  const id = grantSeq();
  const devId = humanDevIds[i % humanDevIds.length];
  const scope = i % 4 === 0
    ? { scope_type: "global", scope_id: "*" }
    : pick(scopes);
  const grantedBy = CURRENT_DEV_ID;
  const temporal = chance(0.35);
  const expires = temporal ? isoAt(int(-10, 45) * DAY) : null;

  return {
    id,
    dev: actor(devId),
    dev_id: devId,
    capability: capabilitySlugs[i % capabilitySlugs.length],
    scope_type: scope.scope_type,
    scope_id: scope.scope_id,
    expires_at: expires,
    is_expired: expires !== null && Date.parse(expires) < Date.now(),
    created_at: isoAgo(int(5, 200) * DAY),
    granted_by_dev_id: grantedBy,
    granted_by: actor(grantedBy),
  } satisfies Grant;
});

export function grantById(id: number): Grant | undefined {
  return grants.find((g) => g.id === id);
}

// ---- Audit log -----------------------------------------------------------

export const auditSeq = makeSeq(50000);

const AUDIT_ACTIONS = [
  "create_team_role",
  "update_team_role",
  "delete_team_role",
  "add_member",
  "remove_member",
  "bulk_add_members",
  "grant_capability",
  "revoke_grant",
  "claim_task",
];

const TARGET_TYPES: Record<string, string> = {
  create_team_role: "team_role",
  update_team_role: "team_role",
  delete_team_role: "team_role",
  add_member: "membership",
  remove_member: "membership",
  bulk_add_members: "team_role",
  grant_capability: "grant",
  revoke_grant: "grant",
  claim_task: "plan",
};

export const auditEntries: AuditEntry[] = Array.from({ length: 60 }, (_, i) => {
  const action = AUDIT_ACTIONS[i % AUDIT_ACTIONS.length];
  const actorId = pick(humanDevIds);
  return {
    id: auditSeq(),
    actor: chance(0.95) ? actor(actorId) : null,
    action,
    target_type: TARGET_TYPES[action] ?? "unknown",
    target_id: String(int(100, 9999)),
    payload_json: {
      capability: action.includes("grant") ? pick(capabilitySlugs) : undefined,
      team_role_slug: action.includes("team") || action.includes("member") ? pick(teamSlugs) : undefined,
      scope: `${pick(scopes).scope_type}:${pick(scopes).scope_id}`,
    },
    created_at: isoAgo(i * int(3, 20) * HOUR),
  } satisfies AuditEntry;
}).sort((a, b) => b.created_at.localeCompare(a.created_at));

export function addAudit(
  action: string,
  targetType: string,
  targetId: string | number,
  payload: Record<string, unknown> | null = null,
): AuditEntry {
  const entry: AuditEntry = {
    id: auditSeq(),
    actor: actor(CURRENT_DEV_ID),
    action,
    target_type: targetType,
    target_id: String(targetId),
    payload_json: payload,
    created_at: new Date().toISOString(),
  };
  auditEntries.unshift(entry);
  return entry;
}

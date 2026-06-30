// Deriva el lineage de reclassify de un Plan (qué kind tuvo originalmente,
// si fue reclasificado, cuándo y por quién).
//
// Camino A (este archivo, hoy): si el BE no expone los campos derivados,
// reconstruimos desde el audit log `GET /plans/{id}/events`. Best-effort:
// el shape del evento que emite `POST /reclassify` no está documentado
// en el ServiceDoc del MCP, así que cubrimos varias formas posibles.
//
// Camino B (futuro): cuando el FR #1484 al MCP entregue, `GET /plans/{id}`
// va a devolver `original_kind`/`reclassified`/`last_reclassify` ya
// derivados server-side. La utility prefiere esos campos si vienen — el
// switch en el consumer es transparente.

import {
  PLAN_KIND_VALUES,
  type PlanEvent,
  type PlanKind,
} from "../api/types";

/** Forma que el BE va a devolver dentro de PlanFull (FR #1484). */
export interface PlanReclassifyLastBE {
  at: string;
  from_kind: PlanKind;
  to_kind: PlanKind;
  actor_dev_id: number | null;
  actor_kind: "human" | "triage_ai";
}

/** Input mínimo para derivar. Coincide con un subset de PlanFull. Los
 *  campos `original_kind`/`reclassified`/`last_reclassify` son opcionales:
 *  presentes => camino B; ausentes => camino A (derivar desde events). */
export interface PlanReclassifyInput {
  kind: PlanKind;
  original_kind?: PlanKind;
  reclassified?: boolean;
  last_reclassify?: PlanReclassifyLastBE | null;
}

/** Resultado normalizado en camelCase que consume el FE. */
export interface ReclassifySummary {
  originalKind: PlanKind;
  reclassified: boolean;
  last: {
    at: string;
    fromKind: PlanKind;
    toKind: PlanKind;
    actorDevId: number | null;
    /** Si `actor_dev_id` viene null y el evento es de triage_ai/bot → "triage_ai".
     *  Si hay dev_id → "human". Si no se puede inferir → "unknown". */
    actorKind: "human" | "triage_ai" | "unknown";
  } | null;
}

// PlanEvent.kind donde un reclassify puede esconderse.
const RECLASSIFY_EVENT_KINDS = new Set([
  "reclassified",
  "reclassify",
  "kind_changed",
]);

// Claves probables del payload para from/to. Ordenadas por preferencia.
const FROM_KEYS = ["from_kind", "from", "old_kind", "previous_kind"];
const TO_KEYS = ["to_kind", "to", "new_kind", "next_kind"];

export function derivePlanReclassify(
  events: PlanEvent[] | undefined,
  plan: PlanReclassifyInput,
): ReclassifySummary {
  // Camino B: el BE ya derivó los campos.
  if (plan.original_kind !== undefined && plan.reclassified !== undefined) {
    return adaptFromBE(plan);
  }
  // Camino A: derivar desde events.
  return deriveFromEvents(events, plan.kind);
}

function adaptFromBE(plan: PlanReclassifyInput): ReclassifySummary {
  const originalKind = plan.original_kind ?? plan.kind;
  const reclassified = plan.reclassified ?? (originalKind !== plan.kind);
  const last = plan.last_reclassify
    ? {
      at: plan.last_reclassify.at,
      fromKind: plan.last_reclassify.from_kind,
      toKind: plan.last_reclassify.to_kind,
      actorDevId: plan.last_reclassify.actor_dev_id,
      actorKind: plan.last_reclassify.actor_kind,
    }
    : null;
  return { originalKind, reclassified, last };
}

function deriveFromEvents(
  events: PlanEvent[] | undefined,
  currentKind: PlanKind,
): ReclassifySummary {
  const noChange: ReclassifySummary = {
    originalKind: currentKind,
    reclassified: false,
    last: null,
  };
  if (!events || events.length === 0) return noChange;

  // Sort ascending por created_at; tolera strings ISO comparando lexicográficamente.
  const sorted = [...events].sort((a, b) =>
    a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0
  );

  // Reconstruir la cadena de cambios de kind.
  const chain: ReclassifyHop[] = [];
  let initialKind: PlanKind | null = null;

  for (const ev of sorted) {
    if (ev.kind === "created") {
      // El evento `created` típicamente trae `kind` o `original_kind` en payload.
      const k = readPlanKind(ev.payload_json, ["kind", "original_kind"]);
      if (k && initialKind === null) initialKind = k;
      continue;
    }
    const hop = readReclassifyHop(ev);
    if (hop) chain.push(hop);
  }

  // 3ra heurística (fallback): si no hubo eventos de reclassify pero el `created`
  // dejó un kind distinto al actual, igual sabemos que hubo reclassify aunque
  // no podemos atribuírselo a un evento puntual.
  if (chain.length === 0) {
    if (initialKind && initialKind !== currentKind) {
      return {
        originalKind: initialKind,
        reclassified: true,
        last: null,
      };
    }
    return noChange;
  }

  // Hubo reclassify(s). originalKind = el `from` del PRIMER hop (más antiguo).
  // Si el `created` también nos dio una pista distinta, preferimos el del hop
  // porque viene directo del evento de cambio.
  const originalKind = chain[0].fromKind ?? initialKind ?? currentKind;
  const lastHop = chain[chain.length - 1];

  return {
    originalKind,
    reclassified: originalKind !== currentKind,
    last: {
      at: lastHop.at,
      fromKind: lastHop.fromKind ?? originalKind,
      toKind: lastHop.toKind ?? currentKind,
      actorDevId: lastHop.actorDevId,
      actorKind: lastHop.actorKind,
    },
  };
}

interface ReclassifyHop {
  at: string;
  fromKind: PlanKind | null;
  toKind: PlanKind | null;
  actorDevId: number | null;
  actorKind: "human" | "triage_ai" | "unknown";
}

/** Heurística 1+2: detecta reclassify en un evento. Devuelve null si no es uno. */
function readReclassifyHop(ev: PlanEvent): ReclassifyHop | null {
  const isDedicated = RECLASSIFY_EVENT_KINDS.has(ev.kind);
  const isTriageAi = ev.kind === "triage_ai";
  if (!isDedicated && !isTriageAi) return null;

  const fromKind = readPlanKind(ev.payload_json, FROM_KEYS);
  const toKind = readPlanKind(ev.payload_json, TO_KEYS);

  // Un triage_ai SIN to_kind en payload es solo análisis IA, no reclassify.
  if (isTriageAi && !toKind && !fromKind) return null;

  const actorDevId = ev.actor_dev_id;
  const actorKind: ReclassifyHop["actorKind"] = isTriageAi
    ? "triage_ai"
    : actorDevId != null
      ? "human"
      : "unknown";

  return {
    at: ev.created_at,
    fromKind,
    toKind,
    actorDevId,
    actorKind,
  };
}

/** Lee la PRIMERA clave válida del payload que matchee un PlanKind conocido. */
function readPlanKind(
  payload: Record<string, unknown> | null,
  keys: readonly string[],
): PlanKind | null {
  if (!payload) return null;
  for (const k of keys) {
    const v = payload[k];
    if (typeof v === "string" && isPlanKind(v)) return v;
  }
  return null;
}

function isPlanKind(v: string): v is PlanKind {
  return (PLAN_KIND_VALUES as readonly string[]).includes(v);
}

import type { PipelineRunOrderByField } from "../../../../../api/types";
import type { TableColumnSpec } from "../../../../../lib/tableColumns";

export type PipelineRunColumnKey =
  | "ticket" | "kind" | "service" | "outcome" | "cost" | "turns"
  | "agentTime" | "started"
  | "priority" | "scope" | "planStatus" | "wallTime" | "idleTime" | "rounds"
  | "execCount" | "models" | "questions" | "topPhase" | "generations"
  | "workers" | "workDiscarded" | "finished" | "lastActivity";

/** `tableId` de `lib/tableColumns`. Estable — cambiarlo tira la preferencia
 *  guardada de todos los users. */
export const PIPELINE_RUNS_TABLE_ID = "infra-pipeline-runs";

/** 8 columnas visibles por default en `xl`; el resto entra por el menú
 *  "Columnas". El default es el mínimo que responde "cuánto salió, de qué
 *  ticket, cómo terminó y cuándo" — el resto es forense. */
export const PIPELINE_RUNS_COLUMNS: ReadonlyArray<
  TableColumnSpec<PipelineRunColumnKey>
> = [
  { key: "ticket", label: "Ticket", alwaysVisible: true },
  { key: "kind", label: "Tipo" },
  { key: "service", label: "Servicio" },
  { key: "outcome", label: "Resultado" },
  { key: "cost", label: "Costo" },
  { key: "turns", label: "Turnos" },
  { key: "agentTime", label: "Cómputo" },
  { key: "started", label: "Inicio" },

  { key: "priority", label: "Prioridad", defaultVisible: false },
  { key: "scope", label: "Scope", defaultVisible: false },
  { key: "planStatus", label: "Estado del plan", defaultVisible: false },
  { key: "wallTime", label: "Reloj", defaultVisible: false },
  { key: "idleTime", label: "Espera", defaultVisible: false },
  { key: "rounds", label: "Rondas", defaultVisible: false },
  { key: "execCount", label: "Corridas", defaultVisible: false },
  { key: "models", label: "Modelos", defaultVisible: false },
  { key: "questions", label: "Preguntas", defaultVisible: false },
  { key: "topPhase", label: "Fase más cara", defaultVisible: false },
  { key: "generations", label: "Generaciones", defaultVisible: false },
  { key: "workers", label: "Workers", defaultVisible: false },
  { key: "workDiscarded", label: "Trabajo descartado", defaultVisible: false },
  { key: "finished", label: "Fin", defaultVisible: false },
  { key: "lastActivity", label: "Última actividad", defaultVisible: false },
];

/** Columna → campo ordenable del backend.
 *
 *  ⚠ **Este mapa es la razón por la que los headers nunca escriben un
 *  `order_by` de string libre.** El backend responde 400 `invalid_order_by`
 *  ante cualquier campo fuera de su whitelist, así que un typo en un header
 *  rompería la tabla entera. Al pasar por un `Record` tipado, un campo
 *  inexistente no compila.
 *
 *  Las columnas ausentes de este mapa **no son ordenables** y su header no
 *  muestra el control de orden — no hay botón muerto. */
export const COLUMN_TO_ORDER_BY: Partial<
  Record<PipelineRunColumnKey, PipelineRunOrderByField>
> = {
  cost: "cost_usd",
  turns: "turns",
  agentTime: "agent_time_s",
  started: "started_at",
  wallTime: "wall_time_s",
  idleTime: "idle_time_s",
  rounds: "rounds",
  execCount: "exec_count",
  questions: "questions_total",
  generations: "generations",
  finished: "finished_at",
  lastActivity: "last_activity_at",
};

/** Columnas que sobreviven debajo de `xl`. El resto se oculta por viewport,
 *  independientemente de la preferencia del menú: en mobile no entran 8
 *  columnas y la alternativa (cards) duplicaría el árbol de render. */
export const PIPELINE_RUNS_MOBILE_COLUMNS: ReadonlySet<PipelineRunColumnKey> =
  new Set(["ticket", "outcome", "cost", "started"]);

/** Columnas numéricas — van alineadas a la derecha con `tabular-nums` para
 *  que los dígitos formen columna y se puedan comparar de un vistazo. */
export const PIPELINE_RUNS_NUMERIC_COLUMNS: ReadonlySet<PipelineRunColumnKey> =
  new Set([
    "cost", "turns", "agentTime", "wallTime", "idleTime", "rounds",
    "execCount", "questions", "generations", "workers",
  ]);

import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type {
  PipelineCostBucket,
  PipelineRunOrderBy,
} from "../../../../../api/types";
import {
  DEFAULT_PIPELINE_COST_BUCKET,
  DEFAULT_PIPELINE_COST_VIEW,
  EMPTY_PIPELINE_RUN_FILTERS,
  type PipelineCostViewMode,
  type PipelineRunFilters,
} from "../types/pipelineCostFilters";
import { sanitizePipelineRunOrderBy } from "../utils/serializePipelineRunFilters";

/** Prefijo de todos los filtros de esta vista.
 *
 *  Existe para que los ~25 campos **no** entren en `InfraFilters`: sería una
 *  explosión del tipo central de la página que ni FE ni BE tocan jamás. La
 *  vista gestiona su propio espacio de nombres sobre el mismo
 *  `useSearchParams`. */
const P = "pr_";

const CSV_KEYS = ["kind", "outcome"] as const;

/** Mapa campo → param, para los que no son el kebab del nombre. Los umbrales
 *  usan nombres cortos porque el querystring ya es largo. */
const PARAM_OF: Record<string, string> = {
  serviceSlug: "svc",
  startedSince: "from",
  startedUntil: "to",
  finishedSince: "fin_from",
  finishedUntil: "fin_to",
  costUsdGte: "cost_gte",
  costUsdLte: "cost_lte",
  turnsGte: "turns_gte",
  wallTimeSGte: "wall_gte",
  wallTimeSLte: "wall_lte",
  agentTimeSGte: "agent_gte",
  idleTimeSGte: "idle_gte",
  roundsGte: "rounds_gte",
  execCountGte: "exec_gte",
  hasQuestions: "q",
  hasTelemetry: "tel",
  workDiscarded: "disc",
  multiWorker: "mw",
  dedupe: "dedupe",
  planStatus: "status",
  planPriority: "prio",
  scopeType: "scope_t",
  scopeId: "scope_id",
  authorEmail: "author",
  assigneeEmail: "assignee",
  sprintId: "sprint",
  mineOnly: "mine",
  awaitingHuman: "awaiting",
  kind: "kind",
  outcome: "outcome",
};

const STRING_KEYS = [
  "serviceSlug", "startedSince", "startedUntil", "finishedSince",
  "finishedUntil", "costUsdGte", "costUsdLte", "turnsGte", "wallTimeSGte",
  "wallTimeSLte", "agentTimeSGte", "idleTimeSGte", "roundsGte", "execCountGte",
  "scopeType", "scopeId", "authorEmail", "assigneeEmail", "sprintId",
  // Escalares, NO CSV — ver el comentario en `PipelineRunFilters`.
  "planStatus", "planPriority",
] as const;

const BOOL_KEYS = [
  "hasQuestions", "hasTelemetry", "workDiscarded", "multiWorker", "mineOnly",
  "awaitingHuman",
] as const;

function param(field: string): string {
  return `${P}${PARAM_OF[field] ?? field}`;
}

export interface PipelineRunUrlState {
  filters: PipelineRunFilters;
  view: PipelineCostViewMode;
  bucket: PipelineCostBucket;
  /** Ya saneado — el consumidor no re-valida. */
  orderBy: PipelineRunOrderBy;
  page: number;
  patchFilters: (patch: Partial<PipelineRunFilters>) => void;
  clearFilters: () => void;
  setView: (v: PipelineCostViewMode) => void;
  setBucket: (b: PipelineCostBucket) => void;
  setOrderBy: (o: PipelineRunOrderBy) => void;
  setPage: (p: number) => void;
}

/** URL state de la vista de costos.
 *
 *  Reglas que hereda del proyecto:
 *  - **`setSp` en forma funcional siempre** (peculiaridad #6): leer `sp` del
 *    closure para computar el próximo valor es "last write wins" cuando varios
 *    sub-componentes despachan en el mismo tick — y acá pasa (cambiar un chip
 *    de filtro resetea la página en el mismo gesto). `sp` queda **fuera** de
 *    las deps de los `useCallback`.
 *  - **No conoce TanStack Query**: sólo expone estado.
 *
 *  Los `pr_*` **no se limpian al cambiar de stack**: persisten sin efecto
 *  mientras `stack !== "pipeline"`, igual que hoy hacen `q`/`leased`. Volver a
 *  `?stack=pipeline` restaura lo que el user dejó. */
export function usePipelineRunFiltersUrl(): PipelineRunUrlState {
  const [sp, setSp] = useSearchParams();

  const filters = useMemo<PipelineRunFilters>(() => {
    const next: PipelineRunFilters = { ...EMPTY_PIPELINE_RUN_FILTERS };
    for (const key of CSV_KEYS) {
      const raw = sp.get(param(key));
      next[key] = raw ? raw.split(",").filter((v) => v !== "") : [];
    }
    for (const key of STRING_KEYS) {
      next[key] = sp.get(param(key)) ?? "";
    }
    for (const key of BOOL_KEYS) {
      next[key] = sp.get(param(key)) === "1";
    }
    // ⚠ `dedupe` arranca en `true` (el default del backend): sólo el `0`
    // explícito lo apaga. Un `?pr_dedupe` ausente NO significa "apagado".
    next.dedupe = sp.get(param("dedupe")) !== "0";
    return next;
  }, [sp]);

  const view = ((): PipelineCostViewMode => {
    const raw = sp.get("view");
    return raw === "table" || raw === "dashboard"
      ? raw
      : DEFAULT_PIPELINE_COST_VIEW;
  })();

  const bucket = ((): PipelineCostBucket => {
    const raw = sp.get(`${P}bucket`);
    return raw === "day" || raw === "week" || raw === "month"
      ? raw
      : DEFAULT_PIPELINE_COST_BUCKET;
  })();

  // Saneado al hidratar: un bookmark viejo con un campo que el backend removió
  // cae al default en silencio en vez de romper la tabla con un 400.
  const orderBy = sanitizePipelineRunOrderBy(sp.get(`${P}order`));

  const page = ((): number => {
    const n = Number(sp.get(`${P}page`));
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  })();

  const patchFilters = useCallback(
    (patch: Partial<PipelineRunFilters>) => {
      setSp(
        (prev) => {
          const p = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            const name = param(key);
            if (key === "dedupe") {
              // Único invertido: se escribe cuando está APAGADO.
              if (value === false) p.set(name, "0");
              else p.delete(name);
            } else if (Array.isArray(value)) {
              if (value.length > 0) p.set(name, value.join(","));
              else p.delete(name);
            } else if (typeof value === "boolean") {
              if (value) p.set(name, "1");
              else p.delete(name);
            } else if (value == null || value === "") {
              p.delete(name);
            } else {
              p.set(name, String(value));
            }
          }
          // Cualquier cambio de filtro invalida la página actual: quedarse en
          // la 7 de un resultado que ahora tiene 2 muestra un vacío que parece
          // "sin resultados".
          p.delete(`${P}page`);
          return p;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  const clearFilters = useCallback(() => {
    setSp(
      (prev) => {
        const p = new URLSearchParams(prev);
        for (const key of Object.keys(EMPTY_PIPELINE_RUN_FILTERS)) {
          p.delete(param(key));
        }
        p.delete(`${P}page`);
        // `view`, `pr_bucket` y `pr_order` NO se tocan: son view-mode, no
        // filtros. Mismo criterio que el `?group=` de `PlansTable`.
        return p;
      },
      { replace: true },
    );
  }, [setSp]);

  const setSingle = useCallback(
    (name: string, value: string | null, resetPage: boolean) => {
      setSp(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (value == null || value === "") p.delete(name);
          else p.set(name, value);
          if (resetPage) p.delete(`${P}page`);
          return p;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  return {
    filters,
    view,
    bucket,
    orderBy,
    page,
    patchFilters,
    clearFilters,
    setView: useCallback(
      (v) => setSingle("view", v === DEFAULT_PIPELINE_COST_VIEW ? null : v, false),
      [setSingle],
    ),
    setBucket: useCallback(
      (b) =>
        setSingle(
          `${P}bucket`,
          b === DEFAULT_PIPELINE_COST_BUCKET ? null : b,
          false,
        ),
      [setSingle],
    ),
    setOrderBy: useCallback(
      (o) => setSingle(`${P}order`, o, true),
      [setSingle],
    ),
    setPage: useCallback(
      (p) => setSingle(`${P}page`, p <= 1 ? null : String(p), false),
      [setSingle],
    ),
  };
}

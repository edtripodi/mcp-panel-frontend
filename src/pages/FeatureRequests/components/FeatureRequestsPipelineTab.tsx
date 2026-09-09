import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PlansFilters } from "../../Plans/components/PlansFilters";
import {
  EMPTY_FILTERS, type PlansFilters as Filters,
} from "../../Plans/types/filters";
import {
  filtersFromUrl, filtersToUrl,
} from "../../Plans/utils/serializeFilters";
import { PipelineJobsSection } from "../../Pipeline/components/PipelineJobsSection";
import {
  applyPlansToJobFilters,
  jobFiltersFromUrl,
  jobFiltersToUrl,
} from "../../Pipeline/utils/serializePipelineFilters";
import { isFrViewParam } from "../utils/frViewParams";

export interface FeatureRequestsPipelineTabProps {
  /** Abre el modal de detalle del plan asociado al job. Lo hostea la página,
   *  que ya tiene una instancia de `PlansModal` para la tab Listado. */
  onOpenPlan: (planId: number) => void;
}

/** Tab "Pipeline" de `/feature-requests`: las 3 bandejas de jobs (triage →
 *  diseño → feature). Absorbió la página top-level `/pipeline`.
 *
 *  Sigue siendo **cross-kind** — sin `planKindFilter`. No es un descuido:
 *  desde que `/pipeline` dejó de existir, ésta es la única UI que llega a los
 *  jobs de `bug` y `directive`. Acotarla a `feature_request` los dejaría
 *  huérfanos. El usuario acota con el filtro de kind de `PlansFilters`. */
export function FeatureRequestsPipelineTab({
  onOpenPlan,
}: FeatureRequestsPipelineTabProps) {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);

  // Preservamos los params que no son filtros (tab activa, stage, bucket, job
  // seleccionado, view modes) cuando el user tipea en la barra:
  // `filtersToUrl` genera un `URLSearchParams` limpio, así que sin este merge
  // un Enter en el input resetea la vista entera — incluida la tab, que te
  // devolvería al Listado. Los `job_*` los reescribe el bridge de abajo.
  const preserveViewParams = (
    prev: URLSearchParams, next: URLSearchParams,
  ) => {
    for (const [key, value] of prev.entries()) {
      if (isFrViewParam(key)) next.set(key, value);
    }
    return next;
  };

  // Bridge PlansFilters → job_* (FR MCP #2003). `PlansFilters` es el master
  // de los campos shared (status, priority, assignee, sprint, scope, dates,
  // awaiting, pending_action, mine_only, etc.). Cada patch/reset sobre la
  // barra shared se refleja en la URL `job_*` que consume el section.
  //
  // Los locales del popover del pipeline (service_slug, status del job,
  // plan_kind, plan_ids, last_error, outcome, classification, awaiting_kind,
  // rangos requested/finished_at) se preservan al no ser tocados por
  // `applyPlansToJobFilters`.
  const rewriteJobParams = (
    prev: URLSearchParams,
    next: URLSearchParams,
    nextPlans: Filters,
  ) => {
    const currentJob = jobFiltersFromUrl(prev);
    const nextJob = applyPlansToJobFilters(currentJob, nextPlans);
    jobFiltersToUrl(next, nextJob);
    return next;
  };

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(
      (prev) => {
        const nextPlans = { ...filtersFromUrl(prev), ...patch };
        const nextParams = filtersToUrl(nextPlans);
        preserveViewParams(prev, nextParams);
        return rewriteJobParams(prev, nextParams, nextPlans);
      },
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp(
      (prev) => {
        const nextParams = filtersToUrl(EMPTY_FILTERS);
        preserveViewParams(prev, nextParams);
        return rewriteJobParams(prev, nextParams, EMPTY_FILTERS);
      },
      { replace: true },
    );
  }, [setSp]);

  return (
    <PipelineJobsSection
      variant="management"
      tableIdPrefix="pipeline-jobs"
      viewModeSection="pipeline"
      // La tab Listado de esta misma página también monta un ViewModeSwitch
      // sobre `?ui=`. Sin clave propia, poner el listado en cards dejaba el
      // pipeline en cards al cambiar de tab.
      viewModeParam="pipeline_ui"
      focusPlanId={filters.id ? Number(filters.id) : null}
      onOpenPlan={onOpenPlan}
      filtersSlot={
        <PlansFilters
          filters={filters}
          onPatch={handlePatchFilters}
          onReset={handleResetFilters}
          compact
        />
      }
    />
  );
}

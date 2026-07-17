import { Card, CardBody } from "@heroui/card";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlansFilters } from "../Plans/components/PlansFilters";
import { PlansModal } from "../Plans/components/PlansModal";
import type { PlansModalView } from "../Plans/types/modalView";
import {
  EMPTY_FILTERS, type PlansFilters as Filters,
} from "../Plans/types/filters";
import {
  filtersFromUrl, filtersToUrl,
} from "../Plans/utils/serializeFilters";
import { PipelineJobsSection } from "./components/PipelineJobsSection";

/** Página top-level `/pipeline`. Vista unificada de las 3 bandejas del
 *  pipeline (triage → diseño → feature) cross-kind. Reemplaza las tabs
 *  "Pipeline" que vivían embebidas en `/plans`, `/bugs`, `/feature-requests`
 *  y `/directives` — la maquinaria era idéntica en las 4, y separarla
 *  duplicaba el chrome sin sumar valor.
 *
 *  Sin `planKindFilter` hardcodeado: el usuario acota con el filtro de
 *  kind de `PlansFilters` (que ya se preserva en la URL). */
export function PipelinePage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);

  // Preservamos los params del pipeline (stage / bucket / job / ui + todos
  // los `job_*` del PipelineJobsSection) cuando el user tipea en la barra
  // de búsqueda — `filtersToUrl` genera un URLSearchParams limpio y sin este
  // merge un Enter en el input resetea el stage/bucket/filtros del pipeline.
  const preserveNonFilterParams = (prev: URLSearchParams, next: URLSearchParams) => {
    for (const [key, value] of prev.entries()) {
      if (
        key === "stage" || key === "bucket" || key === "job" || key === "ui"
        || key.startsWith("job_")
      ) {
        next.set(key, value);
      }
    }
    return next;
  };

  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(
      (prev) => preserveNonFilterParams(
        prev, filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      ),
      { replace: true },
    );
  }, [setSp]);

  const handleResetFilters = useCallback(() => {
    setSp(
      (prev) => preserveNonFilterParams(prev, filtersToUrl(EMPTY_FILTERS)),
      { replace: true },
    );
  }, [setSp]);

  const [modalView, setModalView] = useState<PlansModalView>(null);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pipeline</h1>
          <p className="text-sm text-default-500 mt-1">
            Bandejas de jobs (triage → diseño → feature) cross-kind. Resolvé
            los gates humanos: contestar preguntas, aprobar diseño, aprobar
            merge. Filtrá por kind, service o buscá un plan por id.
          </p>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <PipelineJobsSection
            variant="management"
            tableIdPrefix="pipeline-jobs"
            viewModeSection="pipeline"
            focusPlanId={filters.id ? Number(filters.id) : null}
            onOpenPlan={(planId) =>
              setModalView({ kind: "detail", planId })}
            filtersSlot={
              <PlansFilters
                filters={filters}
                onPatch={handlePatchFilters}
                onReset={handleResetFilters}
                compact
              />
            }
          />
        </CardBody>
      </Card>

      <PlansModal
        view={modalView}
        onClose={() => setModalView(null)}
        onSetView={(next) => setModalView(next)}
      />
    </div>
  );
}

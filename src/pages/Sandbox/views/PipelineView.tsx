import { Card, CardBody } from "@heroui/card";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DESIGN_JOB_STATUS_LABELS, FEATURE_JOB_STATUS_LABELS,
  TRIAGE_JOB_STATUS_LABELS,
} from "../../../api/labels";
import { PipelineActivityTab } from "../../Pipeline/components/PipelineActivityTab";
import { PipelineModal } from "../../Pipeline/components/PipelineModal";
import type { PipelineTab } from "../../Pipeline/components/PipelineTabsNav";
import type { PipelineModalView } from "../../Pipeline/types/modalView";
import type { PipelineJob } from "../components/CompactJobCard";
import { PipelineDetailPanel } from "../components/PipelineDetailPanel";
import { PipelineJobsSidebar } from "../components/PipelineJobsSidebar";
import { JobFiltersBar, type StatusOption } from "../../Pipeline/components/JobFiltersBar";

const VALID_TABS: readonly PipelineTab[] = ["triage", "design", "feature", "activity"];

function parseTab(raw: string | null): PipelineTab {
  return VALID_TABS.includes(raw as PipelineTab) ? (raw as PipelineTab) : "triage";
}

const STATUS_OPTIONS_BY_TAB: Record<PipelineTab, StatusOption[]> = {
  triage: Object.entries(TRIAGE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  design: Object.entries(DESIGN_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  feature: Object.entries(FEATURE_JOB_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  activity: [],
};

/** Vista de bandejas del pipeline embebida en /sandbox?view=pipeline con
 *  layout master-detail (paridad con Services). Header con filtros
 *  compartidos (Service, Status, Recargar). Sidebar con sub-tabs y lista
 *  compacta filtrable. Panel derecho: detalle del job o timeline cuando
 *  el sub-tab es "Actividad".
 *
 *  Estado en URL:
 *    ?tab=triage|design|feature|activity  (default triage sin escribir)
 *    ?service_slug=<slug>                 (default vacío)
 *    ?status=<estado>                     (default vacío; se resetea al
 *                                          cambiar de tab porque los enums
 *                                          difieren entre etapas)
 *    ?job=<id>                            (job seleccionado del tab actual)
 */
export function PipelineView() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();

  const tab = useMemo(() => parseTab(sp.get("tab")), [sp]);
  const serviceSlug = sp.get("service_slug") ?? "";
  const status = sp.get("status") ?? "";
  const selectedJobId = useMemo(() => {
    const raw = sp.get("job");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [sp]);

  const patchUrl = useCallback((patch: {
    tab?: PipelineTab;
    serviceSlug?: string;
    status?: string;
    job?: number | null;
  }) => {
    const params = new URLSearchParams(sp);
    if (patch.tab !== undefined) {
      if (patch.tab === "triage") params.delete("tab");
      else params.set("tab", patch.tab);
    }
    if (patch.serviceSlug !== undefined) {
      if (patch.serviceSlug) params.set("service_slug", patch.serviceSlug);
      else params.delete("service_slug");
    }
    if (patch.status !== undefined) {
      if (patch.status) params.set("status", patch.status);
      else params.delete("status");
    }
    if (patch.job !== undefined) {
      if (patch.job == null) params.delete("job");
      else params.set("job", String(patch.job));
    }
    setSp(params, { replace: true });
  }, [sp, setSp]);

  const handleChangeTab = useCallback((next: PipelineTab) => {
    // Cambiar de tab resetea `?status` (los enums difieren) y `?job` (el id
    // pertenecía al tab anterior). `?service_slug` se preserva.
    patchUrl({ tab: next, status: "", job: null });
  }, [patchUrl]);

  const handleReload = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["getListarTriageJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarDesignJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarFeatureJobs"] });
    qc.invalidateQueries({ queryKey: ["getListarPlanEvents"] });
  }, [qc]);

  // Selección "materializada" del job actual — el sidebar la escribe al
  // clickear, y también el auto-select del primer job del tab activo.
  const [selection, setSelection] = useState<PipelineJob | null>(null);

  // Cuando el user clickea otro job, escribimos URL + snapshot local.
  const handleSelectJob = useCallback((entry: PipelineJob) => {
    setSelection(entry);
    patchUrl({ job: entry.job.id });
  }, [patchUrl]);

  // Sincronizamos si la URL cambia por afuera (back button, deep-link):
  // limpiamos el snapshot cuando `?job=` desaparece o cuando cambia el tab.
  useEffect(() => {
    if (selectedJobId == null) {
      setSelection(null);
      return;
    }
    if (selection != null && selection.job.id !== selectedJobId) {
      // Si el snapshot no matchea (deep-link a un job distinto), lo dejamos
      // en null hasta que el sidebar termine de cargar y auto-elija el que
      // matchea (o el user haga click).
      setSelection(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJobId, tab]);

  const [modalView, setModalView] = useState<PipelineModalView>(null);
  const closeModal = useCallback(() => setModalView(null), []);

  const isActivity = tab === "activity";

  return (
    <Card shadow="sm" className="flex-1 min-h-0">
      <CardBody className="flex flex-col gap-3 h-full overflow-hidden !p-3">
        {/* El header global (Service + Status + Recargar) filtra las 3 bandejas
            de jobs (triage/design/feature). La sub-tab "Actividad" tiene su
            propio panel de filtros (kind + scope_id) porque el modelo es
            distinto (eventos cross-plan, no jobs) — evitamos duplicar el
            "Recargar" acá cuando la actividad ya trae el suyo. */}
        {!isActivity && (
          <JobFiltersBar
            serviceSlug={serviceSlug}
            status={status}
            statusOptions={STATUS_OPTIONS_BY_TAB[tab]}
            onChangeService={(v) => patchUrl({ serviceSlug: v, job: null })}
            onChangeStatus={(v) => patchUrl({ status: v, job: null })}
            onReload={handleReload}
            isFetching={false}
            ariaPrefix="pipeline"
          />
        )}

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside
            className={
              "min-h-0 flex flex-col md:w-80 md:flex-none md:border-r md:border-divider px-2 "
              + (selectedJobId != null || isActivity
                ? "hidden md:flex"
                : "flex flex-1")
            }
            aria-label="Bandeja del pipeline"
          >
            <PipelineJobsSidebar
              tab={tab}
              onChangeTab={handleChangeTab}
              serviceSlug={serviceSlug}
              status={status}
              selectedJobId={selectedJobId}
              onSelectJob={handleSelectJob}
            />
          </aside>

          <div
            key={`${tab}-${selectedJobId ?? "empty"}`}
            className={
              "flex-1 min-w-0 min-h-0 sandbox-detail-enter px-2 "
              + (selectedJobId == null && !isActivity ? "hidden md:flex md:flex-col" : "flex flex-col")
            }
          >
            {isActivity ? (
              <PipelineActivityTab />
            ) : (
              <PipelineDetailPanel
                selection={selection}
                onClose={() => patchUrl({ job: null })}
                onOpenAction={(view) => setModalView(view)}
              />
            )}
          </div>
        </div>
      </CardBody>

      <PipelineModal
        view={modalView}
        onClose={closeModal}
        onSetView={(next) => setModalView(next)}
      />
    </Card>
  );
}

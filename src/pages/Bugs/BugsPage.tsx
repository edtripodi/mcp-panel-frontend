import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { useQueryClient } from "@tanstack/react-query";
import { Bug } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { mcp } from "../../api/managementClient";
import type { PlanFull, PlanKind, PlanPipelineState } from "../../api/types";
import { PlansFilters } from "../Plans/components/PlansFilters";
import { PlansModal } from "../Plans/components/PlansModal";
import type { PlansModalView } from "../Plans/types/modalView";
import {
  EMPTY_FILTERS, type PlansFilters as Filters,
} from "../Plans/types/filters";
import { usePlansTabCounters } from "../Plans/hooks/usePlansTabCounters";
import {
  filtersFromUrl, filtersToUrl,
} from "../Plans/utils/serializeFilters";
import { PipelineJobsSection } from "../Pipeline/components/PipelineJobsSection";
import { activePipelineCount } from "../Pipeline/hooks/useJobBucketCounts";
import { usePipelineSummary } from "../Pipeline/hooks/usePipelineSummary";
import { BugsAutoFixTab } from "./components/BugsAutoFixTab";
import { BugsListTab } from "./components/BugsListTab";
import { BugsTabsNav, type BugsTab } from "./components/BugsTabsNav";
import { useFixJobsActiveCount } from "./hooks/useFixJobsActiveCount";

const BUG_KINDS: PlanKind[] = ["bug"];

interface PageState {
  tab: BugsTab;
  modalView: PlansModalView;
}

const PIPELINE_TITLE = "Jobs en el Pipeline";
const DEFAULT_TITLE = "Bugs";

export function BugsPage() {
  const [state, setState] = useState<PageState>({
    tab: "list",
    modalView: null,
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));
  const qc = useQueryClient();

  // Los filtros viven en la URL y son compartidos con `BugsListTab`. Los
  // derivamos acá para pasarle `PlansFilters` a `PipelineView` como
  // `filtersSlot` — así el usuario ve la misma barra en Listado y Pipeline.
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<Filters>(() => filtersFromUrl(sp), [sp]);
  const handlePatchFilters = useCallback((patch: Partial<Filters>) => {
    setSp(
      (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
      { replace: true },
    );
  }, [setSp]);
  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_FILTERS), { replace: true });
  }, [setSp]);

  const openDetail = (planId: number) =>
    setKey("modalView", { kind: "detail", planId });

  // Chip Pipeline del listado → chooser modal. `navigateToPipelineTab` es el
  // comportamiento clásico: cambia la tab local a "pipeline" + setea `?id=`
  // en la URL para que `filters.id` alimente el focus del PipelineView.
  const openFlow = (planId: number, pipeline: PlanPipelineState) =>
    setKey("modalView", { kind: "pipeline_chooser", planId, pipeline });

  const navigateToPipelineTab = (planId: number) => {
    setKey("tab", "pipeline");
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      params.set("id", String(planId));
      return params;
    }, { replace: true });
  };

  // Resuelve `PlanFull` (usando el cache de la tab si ya lo leyó) para abrir
  // el modal de re-encolado. El `staleTime` matchea el del PlanDetail para
  // aprovechar la misma entry.
  const openRequeue = async (planId: number) => {
    const plan = await qc.ensureQueryData<PlanFull>({
      queryKey: ["getPlan", planId],
      queryFn: async () => (
        await mcp.get<PlanFull>(`/api/management/plans/${planId}`)
      ).data,
      staleTime: 60 * 1000,
    });
    setKey("modalView", { kind: "requeue_autofix", plan });
  };

  // Counters de las 3 tabs. `list` = bugs activos (open). `autofix` = fix_jobs
  // no terminales. `pipeline` = pipeline jobs cross-etapa no terminales (los
  // 3 buckets que requieren ojo: en curso + esperando + necesita humano).
  // Client-side hasta que cierre FR #1876 (aggregate BE).
  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, BUG_KINDS, "bugs-tabs",
  );
  const { count: autofixCount } = useFixJobsActiveCount();
  const { counts: bucketCounts } = usePipelineSummary("bug");
  const tabCounts = {
    list: listCounters.active,
    autofix: autofixCount,
    pipeline: activePipelineCount(bucketCounts),
  };

  const isPipeline = state.tab === "pipeline";

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isPipeline ? PIPELINE_TITLE : DEFAULT_TITLE}
          </h1>
          <p className="text-sm text-default-500 mt-1">
            {isPipeline ? (
              <>
                Bandejas de jobs (triage → diseño → feature) para los bugs.
                Resolvé los gates humanos: contestar preguntas, aprobar
                diseño, aprobar merge.
              </>
            ) : (
              <>
                Listado de bugs y panel del bot de auto-fix. La ACL recorta
                automáticamente lo que cada caller puede ver.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="danger"
            variant="flat"
            startContent={<Bug size={16} />}
            onPress={() => setKey("modalView", { kind: "report_bug" })}
          >
            Reportar bug
          </Button>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <BugsTabsNav
              value={state.tab}
              onChange={(t) => setKey("tab", t)}
              counts={tabCounts}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {state.tab === "list" && (
              <BugsListTab onSelectBug={openDetail} onOpenBugFlow={openFlow} />
            )}
            {state.tab === "autofix" && (
              <BugsAutoFixTab
                onOpenBug={openDetail}
                onRequeueBug={openRequeue}
              />
            )}
            {state.tab === "pipeline" && (
              <PipelineJobsSection
                variant="management"
                planKindFilter="bug"
                tableIdPrefix="pipeline-jobs-bugs"
                viewModeSection="bugs-pipeline"
                focusPlanId={filters.id ? Number(filters.id) : null}
                onOpenPlan={(planId) => openDetail(planId)}
                filtersSlot={
                  <PlansFilters
                    filters={filters}
                    onPatch={handlePatchFilters}
                    onReset={handleResetFilters}
                    showKindFilter={false}
                    awaitingConfig={{ kinds: BUG_KINDS, cacheNamespace: "bugs" }}
                    compact
                  />
                }
              />
            )}
          </div>
        </CardBody>
      </Card>

      <PlansModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSetView={(next) => setKey("modalView", next)}
        onOpenPipelineTab={navigateToPipelineTab}
      />
    </div>
  );
}

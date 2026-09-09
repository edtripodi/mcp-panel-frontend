import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { useQueryClient } from "@tanstack/react-query";
import { Bug } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { mcp } from "../../api/managementClient";
import type { PlanFull, PlanKind, PlanPipelineState } from "../../api/types";
import { PlansModal } from "../Plans/components/PlansModal";
import type { PlansModalView } from "../Plans/types/modalView";
import { EMPTY_FILTERS } from "../Plans/types/filters";
import { useOpenPlanDetailFromUrl } from "../Plans/hooks/useOpenPlanDetailFromUrl";
import { usePlansTabCounters } from "../Plans/hooks/usePlansTabCounters";
import { BugsAutoFixTab } from "./components/BugsAutoFixTab";
import { BugsListTab } from "./components/BugsListTab";
import { BugsTabsNav, type BugsTab } from "./components/BugsTabsNav";
import { useFixJobsActiveCount } from "./hooks/useFixJobsActiveCount";

const BUG_KINDS: PlanKind[] = ["bug"];

interface PageState {
  tab: BugsTab;
  modalView: PlansModalView;
}

export function BugsPage() {
  const [state, setState] = useState<PageState>({
    tab: "list",
    modalView: null,
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));
  const qc = useQueryClient();
  const navigate = useNavigate();

  const openDetail = (planId: number) =>
    setKey("modalView", { kind: "detail", planId });

  // Auto-abre el modal de detail si la URL trae `?detail=<id>` (navegación
  // desde el dashboard). Limpia el param después de abrir.
  useOpenPlanDetailFromUrl(openDetail);

  // Chip Pipeline del listado → chooser modal. "Abrir Pipeline" navega a la
  // tab Pipeline de `/feature-requests`, que absorbió la página top-level
  // `/pipeline`. Sigue siendo cross-kind, así que los jobs de bugs se ven ahí.
  const openFlow = (planId: number, pipeline: PlanPipelineState) =>
    setKey("modalView", { kind: "pipeline_chooser", planId, pipeline });

  const navigateToPipelinePage = (planId: number) => {
    navigate(`/feature-requests?tab=pipeline&id=${planId}`);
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

  // Counters de las 2 tabs. `list` = bugs activos (open). `autofix` = fix_jobs
  // no terminales.
  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, BUG_KINDS, "bugs-tabs",
  );
  const { count: autofixCount } = useFixJobsActiveCount();
  const tabCounts = {
    list: listCounters.active,
    autofix: autofixCount,
  };

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Bugs</h1>
          <p className="text-sm text-default-500 mt-1">
            Listado de bugs y panel del bot de auto-fix. La ACL recorta
            automáticamente lo que cada caller puede ver.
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
          </div>
        </CardBody>
      </Card>

      <PlansModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSetView={(next) => setKey("modalView", next)}
        onOpenPipelineTab={navigateToPipelinePage}
      />
    </div>
  );
}

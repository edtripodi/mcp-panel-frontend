import { Button } from "@heroui/button";
import { Card, CardBody } from "@heroui/card";
import { Lightbulb } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PlanKind } from "../../api/types";
import { usePipelineSummary } from "../Pipeline/hooks/usePipelineSummary";
import { PlansModal } from "../Plans/components/PlansModal";
import { useOpenPlanDetailFromUrl } from "../Plans/hooks/useOpenPlanDetailFromUrl";
import { usePlansTabCounters } from "../Plans/hooks/usePlansTabCounters";
import { EMPTY_FILTERS } from "../Plans/types/filters";
import type { PlansModalView } from "../Plans/types/modalView";
import { FeatureRequestsListTab } from "./components/FeatureRequestsListTab";
import { FeatureRequestsPipelineTab } from "./components/FeatureRequestsPipelineTab";
import {
  FeatureRequestsTabsNav, parseFeatureRequestsTab,
  type FeatureRequestsTab,
} from "./components/FeatureRequestsTabsNav";

const FEATURE_REQUEST_ONLY: PlanKind[] = ["feature_request"];

/** Página `/feature-requests`. Dos tabs, análoga a `/bugs`:
 *
 *  - **Listado** — Plan(kind='feature_request') con la maquinaria de /plans.
 *  - **Pipeline** — las 3 bandejas de jobs (triage → diseño → feature).
 *    Absorbió la página top-level `/pipeline`, que dejó de existir.
 *
 *  La tab Pipeline es **cross-kind**: también es el único acceso a los jobs de
 *  `bug` y `directive`. Es la deuda conocida de este layout — una bandeja
 *  cross-kind vive bajo un título que dice "Feature requests". */
export function FeatureRequestsPage() {
  const [sp, setSp] = useSearchParams();
  const tab = useMemo(() => parseFeatureRequestsTab(sp.get("tab")), [sp]);

  const setTab = useCallback((next: FeatureRequestsTab) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next === "list") params.delete("tab");
      else params.set("tab", next);
      return params;
    }, { replace: true });
  }, [setSp]);

  const [modalView, setModalView] = useState<PlansModalView>(null);

  const openDetail = useCallback(
    (planId: number) => setModalView({ kind: "detail", planId }),
    [],
  );

  // Auto-abre el modal de detail si la URL trae `?detail=<id>` (navegación
  // desde el dashboard). Limpia el param después de abrir.
  useOpenPlanDetailFromUrl(openDetail);

  // "Abrir Pipeline" del chooser modal: antes navegaba a `/pipeline?id=<X>`.
  // Ahora es un cambio de tab local — el `id` alimenta el `focusPlanId` de la
  // sección, que escanea las 3 bandejas y abre el job de ese plan.
  const openPipelineForPlan = useCallback((planId: number) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      params.set("tab", "pipeline");
      params.set("id", String(planId));
      return params;
    }, { replace: true });
  }, [setSp]);

  // Badge del Listado: FRs activos, sin heredar los filtros de la vista (mismo
  // criterio que `/bugs`, que cuenta sobre `EMPTY_FILTERS`).
  const { counts: listCounters } = usePlansTabCounters(
    EMPTY_FILTERS, FEATURE_REQUEST_ONLY, "fr-tabs",
  );
  // Badge del Pipeline: gates humanos abiertos cross-etapa. Es el mismo número
  // que antes pintaba el dot del nav de `/pipeline`.
  const pipelineSummary = usePipelineSummary();
  const pipelineGates = pipelineSummary.isLoading
    ? undefined
    : pipelineSummary.counts.awaiting_answers
      + pipelineSummary.counts.needs_human;

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-foreground">Feature requests</h1>
          <p className="text-sm text-default-500 mt-1">
            Pedidos de superficie nueva (endpoints, vistas, capacidades) sobre
            backends y frontends. Se auto-ejecutan por el pipeline (triage →
            diseño → feature); las bandejas de jobs viven en la tab Pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            color="success"
            variant="flat"
            startContent={<Lightbulb size={16} />}
            onPress={() => setModalView({ kind: "create_feature_request" })}
          >
            Crear feature request
          </Button>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <FeatureRequestsTabsNav
              value={tab}
              onChange={setTab}
              counts={{ list: listCounters.active, pipeline: pipelineGates }}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {tab === "list" && (
              <FeatureRequestsListTab
                onSelectPlan={openDetail}
                onOpenFlow={(planId, pipeline) =>
                  setModalView({ kind: "pipeline_chooser", planId, pipeline })}
              />
            )}
            {tab === "pipeline" && (
              <FeatureRequestsPipelineTab onOpenPlan={openDetail} />
            )}
          </div>
        </CardBody>
      </Card>

      <PlansModal
        view={modalView}
        onClose={() => setModalView(null)}
        onSetView={(next) => setModalView(next)}
        onOpenPipelineTab={openPipelineForPlan}
      />
    </div>
  );
}

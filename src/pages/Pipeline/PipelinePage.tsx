import { Card, CardBody } from "@heroui/card";
import { useState } from "react";
import { DesignJobsTab } from "./components/DesignJobsTab";
import { FeatureJobsTab } from "./components/FeatureJobsTab";
import { PipelineActivityTab } from "./components/PipelineActivityTab";
import { PipelineModal } from "./components/PipelineModal";
import { PipelineTabsNav, type PipelineTab } from "./components/PipelineTabsNav";
import { TriageJobsTab } from "./components/TriageJobsTab";
import type { PipelineModalView } from "./types/modalView";

interface PageState {
  tab: PipelineTab;
  modalView: PipelineModalView;
}

/** Sección /pipeline — pipeline de features del auto-fixer (triage → design
 *  → feature) + timeline cross-plan. Cada bandeja fetchea aparte y recorta
 *  por ACL server-side; el detalle de cada job abre en el modal único. */
export function PipelinePage() {
  const [state, setState] = useState<PageState>({
    tab: "triage",
    modalView: null,
  });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pipeline</h1>
          <p className="text-sm text-default-500 mt-1">
            Pipeline de features del auto-fixer: triage de intención → diseño
            (ping-pong con el designer) → implementación (executor + verdicts).
            La ACL recorta automáticamente lo que cada caller puede ver.
          </p>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <PipelineTabsNav
              value={state.tab}
              onChange={(t) => setKey("tab", t)}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            {state.tab === "triage" && (
              <TriageJobsTab
                onOpenDetail={(job) =>
                  setKey("modalView", { kind: "triage_detail", job })}
              />
            )}
            {state.tab === "design" && (
              <DesignJobsTab
                onOpenDetail={(job) =>
                  setKey("modalView", { kind: "design_detail", job })}
              />
            )}
            {state.tab === "feature" && (
              <FeatureJobsTab
                onOpenDetail={(job) =>
                  setKey("modalView", { kind: "feature_detail", job })}
              />
            )}
            {state.tab === "activity" && <PipelineActivityTab />}
          </div>
        </CardBody>
      </Card>

      <PipelineModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onSetView={(next) => setKey("modalView", next)}
      />
    </div>
  );
}

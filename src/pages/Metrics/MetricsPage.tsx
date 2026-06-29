import { Card, CardBody } from "@heroui/card";
import { Divider } from "@heroui/divider";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { ActivityHeatmapView } from "./components/ActivityHeatmapView";
import { DevMetricsView } from "./components/DevMetricsView";
import { GeneralMetricsView } from "./components/GeneralMetricsView";
import { LlmUsageView } from "./components/LlmUsageView";
import { MetricsViewTabs } from "./components/MetricsViewTabs";
import { TeamMetricsView } from "./components/TeamMetricsView";
import type { MetricsView } from "./types/views";

interface PageStateUrl {
  view: MetricsView;
  devEmail: string;
  teamSlug: string;
}

function readUrlState(sp: URLSearchParams): PageStateUrl {
  const rawView = sp.get("view") ?? "";
  const view: MetricsView =
    rawView === "dev" ? "dev" :
    rawView === "team" ? "team" :
    rawView === "llm" ? "llm" :
    rawView === "activity" ? "activity" :
    "general";
  return {
    view,
    devEmail: sp.get("dev") ?? "",
    teamSlug: sp.get("team") ?? "",
  };
}

function writeUrlState(s: PageStateUrl): URLSearchParams {
  const sp = new URLSearchParams();
  if (s.view !== "general") sp.set("view", s.view);
  if (s.devEmail) sp.set("dev", s.devEmail);
  if (s.teamSlug) sp.set("team", s.teamSlug);
  return sp;
}

export function MetricsPage() {
  // Regla 1: sin hooks custom. Regla 6: state derivado de la URL con useMemo.
  const [sp, setSp] = useSearchParams();
  const state = useMemo<PageStateUrl>(() => readUrlState(sp), [sp]);

  const patch = useCallback((p: Partial<PageStateUrl>) => {
    setSp(writeUrlState({ ...readUrlState(sp), ...p }), { replace: true });
  }, [setSp, sp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Metrics</h1>
        <p className="text-sm text-default-500 mt-1">
          Workload por dev, agregados por team y uso del gateway LLM.
        </p>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <MetricsViewTabs
              value={state.view}
              onChange={(v) => patch({ view: v })}
            />
          </div>
          <Divider className="flex-shrink-0" />
          <div className="flex-1 min-h-0 overflow-y-auto">
            {state.view === "general" && <GeneralMetricsView />}
            {state.view === "dev" && (
              <DevMetricsView
                devEmail={state.devEmail}
                onChangeDev={(email) => patch({ devEmail: email })}
              />
            )}
            {state.view === "team" && (
              <TeamMetricsView
                teamSlug={state.teamSlug}
                onChangeTeam={(slug) => patch({ teamSlug: slug })}
              />
            )}
            {state.view === "llm" && <LlmUsageView />}
            {state.view === "activity" && <ActivityHeatmapView />}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

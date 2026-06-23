import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { TimeConfigSection } from "./components/TimeConfigSection";
import { TimesheetSection } from "./components/TimesheetSection";
import {
  TIME_VIEW_VALUES, TimeTabs, type TimeView,
} from "./components/TimeTabs";
import { TimeTodaySection } from "./components/TimeTodaySection";

function parseView(raw: string | null): TimeView {
  return TIME_VIEW_VALUES.includes(raw as TimeView)
    ? (raw as TimeView)
    : "stats";
}

export function TimePage() {
  const [sp, setSp] = useSearchParams();
  const view = useMemo<TimeView>(() => parseView(sp.get("view")), [sp]);

  const setView = useCallback((next: TimeView) => {
    const nextSp = new URLSearchParams(sp);
    if (next === "stats") nextSp.delete("view");
    else nextSp.set("view", next);
    setSp(nextSp, { replace: true });
  }, [sp, setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4 overflow-hidden">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Mi tiempo</h1>
        <p className="text-sm text-default-500 mt-1">
          Transparencia de los heartbeats que tu CLI manda al MCP. Estadísticas
          de hoy y la semana en curso (ISO), y configuración del tracking.
        </p>
      </header>

      <div className="flex-shrink-0">
        <TimeTabs value={view} onChange={setView} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {view === "stats" ? (
          <div className="flex flex-col gap-4">
            <TimeTodaySection />
            <TimesheetSection />
          </div>
        ) : (
          <TimeConfigSection />
        )}
      </div>
    </div>
  );
}

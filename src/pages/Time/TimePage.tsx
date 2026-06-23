import { TimeConfigSection } from "./components/TimeConfigSection";
import { TimesheetSection } from "./components/TimesheetSection";
import { TimeTodaySection } from "./components/TimeTodaySection";

export function TimePage() {
  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4 overflow-y-auto">
      <header className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-foreground">Mi tiempo</h1>
        <p className="text-sm text-default-500 mt-1">
          Transparencia de los heartbeats que tu CLI manda al MCP. Mostrás
          tu configuración, lo que TimeWatch tiene de vos hoy y el agregado
          de la semana en curso (ISO).
        </p>
      </header>

      <div className="flex flex-col gap-4 flex-1 min-h-0">
        <TimeConfigSection />
        <TimeTodaySection />
        <TimesheetSection />
      </div>
    </div>
  );
}

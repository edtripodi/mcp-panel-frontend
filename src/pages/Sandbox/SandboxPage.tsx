import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { SandboxViewToggle } from "./components/SandboxViewToggle";
import {
  DEFAULT_SANDBOX_VIEW, parseSandboxView, type SandboxViewMode,
} from "./types/viewMode";
import { SandboxAuditView } from "./views/SandboxAuditView";
import { ServicesView } from "./views/ServicesView";

/** Página raíz de /sandbox. Orquesta el toggle "Services | Pipeline" y
 *  delega el render a la subvista correspondiente. Cada subvista maneja sus
 *  propios filtros y estado (URL como source of truth), lo único global es
 *  `?view=`. */
export function SandboxPage() {
  const [sp, setSp] = useSearchParams();

  const view = useMemo<SandboxViewMode>(
    () => parseSandboxView(sp.get("view")),
    [sp],
  );

  const setView = useCallback((next: SandboxViewMode) => {
    const params = new URLSearchParams(sp);
    if (next === DEFAULT_SANDBOX_VIEW) params.delete("view");
    else params.set("view", next);
    setSp(params, { replace: true });
  }, [sp, setSp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-col gap-3 flex-shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Sandbox</h1>
            <p className="text-sm text-default-500 mt-1">
              {view === "services"
                ? "Estado del mount (lease sobre el sandbox) y worktrees de cada backend."
                : (
                    <>
                      Auditoría de la infra del sandbox: qué branch/commit
                      está corriendo en cada backend, quién lo tocó, TTL del
                      lease, cola de espera y feature_jobs vivos. Las acciones
                      humanas del pipeline (contestar / aprobar / reintentar)
                      viven en{" "}
                      <code>/bugs &gt; Pipeline</code> y{" "}
                      <code>/feature-requests &gt; Pipeline</code>.
                    </>
                  )}
            </p>
          </div>
        </div>
        <SandboxViewToggle value={view} onChange={setView} />
      </header>

      {view === "services" ? <ServicesView /> : <SandboxAuditView />}
    </div>
  );
}

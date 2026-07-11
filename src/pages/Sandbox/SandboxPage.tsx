import { useMemo } from "react";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { useMountsSse } from "./hooks/useMountsSse";
import { ServicesView } from "./views/ServicesView";

/** Página raíz de `/sandbox`. Single-view: monta directamente `ServicesView`,
 *  que integra sidebar de sandboxes + `SandboxAuditView` como empty state
 *  (dashboard de auditoría con Panorama del catálogo, Sandboxes vivos y
 *  Timeline).
 *
 *  Historia: hubo un toggle "Services | Auditoría" (`?view=pipeline`) hasta
 *  que se unificó todo bajo esta arquitectura. Bookmarks al `?view=pipeline`
 *  siguen funcionando — el param se ignora silenciosamente y el user cae en
 *  la vista única.
 *
 *  Ownership del stream SSE: `useMountsSse` vive acá, no en `ServicesView` ni
 *  `SandboxAuditView`. Ambas hijas patchean el mismo cache `getMountsBulk`,
 *  así que basta con UN stream cubriendo `workspace.services` (la unión de
 *  slugs legibles). Antes cada view abría su propio stream → 2 conexiones y
 *  el detail panel dejaba de recibir push en cuanto se seleccionaba un
 *  slug (porque `SandboxAuditView` se desmontaba). */
export function SandboxPage() {
  const { workspace } = useWorkspace();
  const readableSlugs = useMemo(
    () => workspace.services.map((s) => s.slug),
    [workspace.services],
  );
  useMountsSse(readableSlugs);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-col gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Sandbox</h1>
          <p className="text-sm text-default-500 mt-1">
            Estado del mount (lease sobre el sandbox), worktrees y auditoría
            de la infra por backend. Las acciones humanas del pipeline
            (contestar / aprobar / reintentar) viven en{" "}
            <code>/bugs &gt; Pipeline</code> y{" "}
            <code>/feature-requests &gt; Pipeline</code>.
          </p>
        </div>
      </header>

      <ServicesView />
    </div>
  );
}

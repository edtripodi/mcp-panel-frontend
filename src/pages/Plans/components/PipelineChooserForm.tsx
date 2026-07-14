import { Button } from "@heroui/button";
import { ExternalLink, LayoutPanelLeft } from "lucide-react";

// Modal chico que aparece al clickear el chip Pipeline del listado. Ofrece
// dos rutas: ver el detalle embebido acá mismo (tab Resolución del plan) o
// saltar a la tab Pipeline top-level (bandeja completa de jobs).

export interface PipelineChooserFormProps {
  planId: number;
  /** Abre el modal de detalle del plan focuseado en la tab "Resolución"
   *  (donde viven las acciones inline del pipeline). */
  onOpenHere: () => void;
  /** Navega a la tab Pipeline top-level de la página con el plan focuseado
   *  (comportamiento clásico del chip). */
  onOpenTab: () => void;
  onCancel: () => void;
}

export function PipelineChooserForm({
  planId, onOpenHere, onOpenTab, onCancel,
}: PipelineChooserFormProps) {
  return (
    <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
      <header className="px-4 md:px-6 py-4 border-b border-divider flex-shrink-0">
        <h2 className="text-lg font-semibold text-foreground">
          Resolver pipeline de #{planId}
        </h2>
        <p className="text-xs text-default-500 mt-1">
          Elegí cómo continuar con el job del pipeline.
        </p>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-3">
        <button
          type="button"
          onClick={onOpenHere}
          className={
            "w-full flex items-start gap-3 text-left rounded-md border "
            + "border-divider p-3 hover:bg-default-100 transition"
          }
        >
          <LayoutPanelLeft
            size={18}
            className="text-primary shrink-0 mt-0.5"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">Abrir aquí</p>
            <p className="text-xs text-default-500 mt-0.5">
              Embebe el detalle del <strong>job del pipeline</strong> con sus
              sub-tabs (Resumen · Verificación · Recursos · JSON) y las
              acciones (contestar, aprobar, reintentar) sin salir del listado.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenTab}
          className={
            "w-full flex items-start gap-3 text-left rounded-md border "
            + "border-divider p-3 hover:bg-default-100 transition"
          }
        >
          <ExternalLink
            size={18}
            className="text-default-500 shrink-0 mt-0.5"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              Abrir Pipeline
            </p>
            <p className="text-xs text-default-500 mt-0.5">
              Salta a la tab <strong>Pipeline</strong> top-level de la página
              con este plan focuseado — vista completa de la bandeja de jobs.
            </p>
          </div>
        </button>
      </main>

      <footer className="px-4 md:px-6 py-3 border-t border-divider flex flex-wrap justify-end gap-2 flex-shrink-0">
        <Button size="sm" variant="light" onPress={onCancel}>Cancelar</Button>
      </footer>
    </div>
  );
}

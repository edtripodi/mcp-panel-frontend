import { useState } from "react";
import { InfraFiltersSlotProvider } from "./components/InfraFiltersSlot";
import { InfraStackSubTabs } from "./components/InfraStackSubTabs";
import { useInfraFilters } from "./hooks/useInfraFilters";
import {
  INFRA_STACK_VALUES,
  type InfraStack,
} from "./types/filters";
import { BeUnifiedView } from "./views/be-unified/BeUnifiedView";
import { FeUnifiedView } from "./views/fe-unified/FeUnifiedView";
import { PipelineCostView } from "./views/pipeline-cost/PipelineCostView";

/** Página raíz de `/infraestructura`. 3 tabs top-level en el eje `stack`:
 *
 *  - `fe` | `be` — unifican Sandbox+Producción; cada una abre un DetailPanel
 *    que muestra ambos entornos internamente. Rollout en 8 fases documentado
 *    en `_VIEW.md` y en plan MCP #2180. La operativa BE (migrar/reiniciar/
 *    ejecutar comandos) se accede desde la tab `be` — botón en el header del
 *    detail panel + chip icon-only en cada minicard. Hasta el refactor Ops→BE
 *    vivía como tab top-level `operativa`, hoy removida.
 *  - `pipeline` — costos del pipeline automático (#2406). No habla de
 *    entornos: es la factura de lo que gastaron los bugs y features que
 *    ejecutó el bot. Su propio `_VIEW.md` en `views/pipeline-cost/`.
 *
 *  URL state centralizado en `useInfraFilters`. Los ejes `env`, `ctab` y
 *  `dtab` fueron removidos; si entran (links viejos), el hook los limpia sin
 *  redirect. `?stack=operativa` reescribe a `be`. */
export function InfraestructuraPage() {
  const { filters, patchFilters } = useInfraFilters();
  const [filtersSlotNode, setFiltersSlotNode] = useState<HTMLDivElement | null>(
    null,
  );

  return (
    <div className="flex flex-col h-full min-h-0 w-full overflow-hidden p-4 md:p-6 gap-4">
      <header className="flex flex-col gap-3 flex-shrink-0">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground">Infraestructura</h1>
          <p className="text-sm text-default-500 mt-1">
            Estado de sandboxes, builds y promociones a producción — FE y BE
            unificados por stack.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-divider">
          <InfraStackSubTabs
            value={filters.stack}
            availableStacks={INFRA_STACK_VALUES}
            onChange={(stack) =>
              patchFilters({ stack, slug: null, drawer: null })
            }
          />
          <div
            ref={setFiltersSlotNode}
            className="ml-auto flex items-center gap-2 min-w-0 pb-2 overflow-x-auto"
          />
        </div>
      </header>

      <InfraFiltersSlotProvider target={filtersSlotNode}>
        {renderView(filters.stack)}
      </InfraFiltersSlotProvider>
    </div>
  );
}

function renderView(stack: InfraStack) {
  if (stack === "fe") return <FeUnifiedView />;
  if (stack === "pipeline") return <PipelineCostView />;
  return <BeUnifiedView />;
}

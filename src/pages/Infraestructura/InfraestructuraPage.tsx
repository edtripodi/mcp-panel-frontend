import { useState } from "react";
import { InfraEmptySelection } from "./components/InfraEmptySelection";
import { InfraEnvBanner } from "./components/InfraEnvBanner";
import { InfraEnvTabs } from "./components/InfraEnvTabs";
import { InfraFiltersSlotProvider } from "./components/InfraFiltersSlot";
import { InfraStackSubTabs } from "./components/InfraStackSubTabs";
import { useInfraFilters } from "./hooks/useInfraFilters";
import type { InfraEnv, InfraStack } from "./types/filters";
import { SbxBeView } from "./views/sbx/SbxBeView";
import { SbxFeView } from "./views/sbx/SbxFeView";
import { ProdBeView } from "./views/prod/ProdBeView";
import { ProdFeView } from "./views/prod/ProdFeView";

/** Vistas implementadas por env. Las 4 combinaciones (env × stack) están
 *  activas — Fase 4 completó el rediseño. */
const AVAILABLE_STACKS_BY_ENV: Record<InfraEnv, readonly InfraStack[]> = {
  sandbox: ["fe", "be"],
  prod: ["fe", "be"],
};

/** Página raíz de `/infraestructura`. Unifica el ex-`/sandbox` y ex-`/deployments`
 *  bajo una estructura env × stack (Sandbox|Producción × FE|BE). Rollout en 6
 *  fases documentado en `_VIEW.md` y en plan MCP #2114.
 *
 *  Fase 0: shell navegable con embeds 1:1 de las vistas existentes. Sin
 *  regresiones funcionales. Rediseño real a layout 2col + drawer en Fases 1+.
 *
 *  URL state centralizado en `useInfraFilters`; el `env` y `stack` viven en
 *  la URL (`?env=&stack=`) — permite bookmarks profundos y compatibilidad
 *  con los redirects de `/sandbox` y `/deployments`. */
export function InfraestructuraPage() {
  const { filters, patchFilters } = useInfraFilters();
  const [filtersSlotNode, setFiltersSlotNode] = useState<HTMLDivElement | null>(
    null,
  );
  const availableStacks = AVAILABLE_STACKS_BY_ENV[filters.env];

  const effectiveStack: InfraStack = availableStacks.includes(filters.stack)
    ? filters.stack
    : availableStacks[0];

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-col gap-3 flex-shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground">Infraestructura</h1>
            <p className="text-sm text-default-500 mt-1">
              Estado de sandboxes, builds y promociones a producción — FE y BE
              en un mismo tablero.
            </p>
          </div>
          <InfraEnvBanner env={filters.env} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-divider">
          <InfraEnvTabs
            value={filters.env}
            onChange={(env) =>
              patchFilters({ env, stack: null, slug: null, drawer: null })
            }
          />
          <InfraStackSubTabs
            value={effectiveStack}
            availableStacks={availableStacks}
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
        {renderView(filters.env, effectiveStack)}
      </InfraFiltersSlotProvider>
    </div>
  );
}

function renderView(env: InfraEnv, stack: InfraStack) {
  if (env === "sandbox" && stack === "be") return <SbxBeView />;
  if (env === "sandbox" && stack === "fe") return <SbxFeView />;
  if (env === "prod" && stack === "fe") return <ProdFeView />;
  if (env === "prod" && stack === "be") return <ProdBeView />;
  return <InfraEmptySelection env={env} stack={stack} />;
}

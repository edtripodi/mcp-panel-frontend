import { Card, CardBody } from "@heroui/card";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CatalogFilters } from "./components/CatalogFilters";
import { CatalogModal } from "./components/CatalogModal";
import { FrontendProjectsTable } from "./components/FrontendProjectsTable";
import { ServicesTable } from "./components/ServicesTable";
import {
  EMPTY_CATALOG_FILTERS, type CatalogFiltersState,
} from "./types/filters";
import type { CatalogModalView } from "./types/modalView";
import { filtersFromUrl, filtersToUrl } from "./utils/serializeFilters";

interface PageState {
  modalView: CatalogModalView;
}

export function CatalogPage() {
  const [sp, setSp] = useSearchParams();
  const filters = useMemo<CatalogFiltersState>(
    () => filtersFromUrl(sp), [sp],
  );

  const [state, setState] = useState<PageState>({ modalView: null });
  const setKey = <K extends keyof PageState>(k: K, v: PageState[K]) =>
    setState((prev) => ({ ...prev, [k]: v }));

  const handlePatchFilters = useCallback(
    (patch: Partial<CatalogFiltersState>) => {
      setSp(
        (prev) => filtersToUrl({ ...filtersFromUrl(prev), ...patch }),
        { replace: true },
      );
    },
    [setSp],
  );

  const handleResetFilters = useCallback(() => {
    setSp(filtersToUrl(EMPTY_CATALOG_FILTERS), { replace: true });
  }, [setSp]);

  const openService = (slug: string) =>
    setKey("modalView", { kind: "service", slug });
  const openFrontend = (slug: string) =>
    setKey("modalView", { kind: "frontend_project", slug });

  // Deep-link desde el SearchPalette: `?open=<slug>` combinado con el `kind`
  // actual abre el detail correspondiente y consume el param para que el
  // estado de la URL quede limpio (los filtros siguen reflejándose).
  useEffect(() => {
    const openSlug = sp.get("open");
    if (!openSlug) return;
    if (filters.kind === "service") openService(openSlug);
    else openFrontend(openSlug);
    const next = new URLSearchParams(sp);
    next.delete("open");
    setSp(next, { replace: true });
    // openService/openFrontend son estables (cierre sobre setState); el
    // efecto se dispara solo cuando llega un `open` nuevo en la URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  return (
    <div className="flex flex-col h-full w-full p-4 md:p-6 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Catálogo</h1>
          <p className="text-sm text-default-500 mt-1">
            Backends (services) y frontend projects registrados. Cada item
            expone su brief markdown y el grafo de consumo (FE ⇄ services).
          </p>
        </div>
      </header>

      <Card shadow="sm" className="flex-1 min-h-0">
        <CardBody className="flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-shrink-0">
            <CatalogFilters
              filters={filters}
              onPatch={handlePatchFilters}
              onReset={handleResetFilters}
            />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {filters.kind === "service" ? (
              <ServicesTable
                search={filters.search}
                onSelectSlug={openService}
              />
            ) : (
              <FrontendProjectsTable
                search={filters.search}
                onSelectSlug={openFrontend}
              />
            )}
          </div>
        </CardBody>
      </Card>

      <CatalogModal
        view={state.modalView}
        onClose={() => setKey("modalView", null)}
        onOpenService={openService}
        onOpenFrontend={openFrontend}
      />
    </div>
  );
}

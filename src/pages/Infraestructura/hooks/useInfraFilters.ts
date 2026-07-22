import { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  INFRA_STACK_VALUES,
  type InfraFilterPatch,
  type InfraFilters,
  type InfraStack,
} from "../types/filters";

function parseStack(raw: string | null): InfraStack {
  return INFRA_STACK_VALUES.includes(raw as InfraStack)
    ? (raw as InfraStack)
    : "be";
}

/** URL state centralizado de `/infraestructura`. `patchFilters` usa la forma
 *  funcional de `setSp` (peculiaridad #6 del CLAUDE.md del proyecto) —
 *  imprescindible cuando varios sub-componentes despachan updates en el
 *  mismo tick (tabs + selección de slug + drawer). Nunca leemos `sp` del
 *  closure para computar el próximo valor.
 *
 *  Backwards-compat: si entra `?env=sandbox|prod` (link viejo pre-unificación
 *  Sbx+Prod), lo removemos del URL sin redirect. La selección se ignora — la
 *  vista unificada por stack muestra ambos entornos siempre. */
export function useInfraFilters() {
  const [sp, setSp] = useSearchParams();

  useEffect(() => {
    if (sp.has("env")) {
      setSp(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.delete("env");
          return p;
        },
        { replace: true },
      );
    }
  }, [sp, setSp]);

  const filters: InfraFilters = useMemo(
    () => ({
      stack: parseStack(sp.get("stack")),
      slug: sp.get("slug") ?? null,
      drawer: sp.get("drawer") ?? null,
      q: sp.get("q") ?? "",
      leased: sp.get("leased") === "1",
      tab: sp.get("tab") ?? null,
    }),
    [sp],
  );

  const patchFilters = useCallback(
    (patch: InfraFilterPatch) => {
      setSp(
        (prev) => {
          const p = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (key === "leased") {
              if (value) p.set("leased", "1");
              else p.delete("leased");
            } else if (value == null || value === "") {
              p.delete(key);
            } else {
              p.set(key, String(value));
            }
          }
          return p;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  return { filters, patchFilters };
}

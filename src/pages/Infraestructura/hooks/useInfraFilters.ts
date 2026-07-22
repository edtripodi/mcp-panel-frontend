import { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  INFRA_STACK_VALUES,
  type InfraFilterPatch,
  type InfraFilters,
  type InfraStack,
} from "../types/filters";

const STACK_STORAGE_KEY = "infra:last-stack";
const DEFAULT_STACK: InfraStack = "fe";

function readStoredStack(): InfraStack | null {
  try {
    const raw = window.localStorage.getItem(STACK_STORAGE_KEY);
    return INFRA_STACK_VALUES.includes(raw as InfraStack)
      ? (raw as InfraStack)
      : null;
  } catch {
    return null;
  }
}

function writeStoredStack(stack: InfraStack) {
  try {
    window.localStorage.setItem(STACK_STORAGE_KEY, stack);
  } catch {
    // localStorage lleno o unavailable — el UI sigue funcionando en memoria.
  }
}

/** Prioridad de resolución del `stack`:
 *  1. URL param `?stack=fe|be` (bookmark explícito).
 *  2. `localStorage[STACK_STORAGE_KEY]` (la última tab abierta).
 *  3. `DEFAULT_STACK` (`fe`). */
function parseStack(raw: string | null): InfraStack {
  if (raw && INFRA_STACK_VALUES.includes(raw as InfraStack)) {
    return raw as InfraStack;
  }
  return readStoredStack() ?? DEFAULT_STACK;
}

/** URL state centralizado de `/infraestructura`. `patchFilters` usa la forma
 *  funcional de `setSp` (peculiaridad #6 del CLAUDE.md del proyecto) —
 *  imprescindible cuando varios sub-componentes despachan updates en el
 *  mismo tick (tabs + selección de slug + drawer). Nunca leemos `sp` del
 *  closure para computar el próximo valor.
 *
 *  Backwards-compat: si entra `?env=sandbox|prod` (link viejo pre-unificación
 *  Sbx+Prod), lo removemos del URL sin redirect. La selección se ignora — la
 *  vista unificada por stack muestra ambos entornos siempre.
 *
 *  Persistencia del stack: cada vez que el `stack` efectivo cambia, se
 *  persiste en `localStorage[STACK_STORAGE_KEY]`. En próximas visitas sin
 *  `?stack=` explícito, restauramos la última tab abierta. Default `fe` si
 *  no hay nada guardado. */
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

  useEffect(() => {
    writeStoredStack(filters.stack);
  }, [filters.stack]);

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

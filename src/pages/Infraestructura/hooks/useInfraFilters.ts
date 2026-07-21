import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  INFRA_ENV_VALUES,
  INFRA_STACK_VALUES,
  type InfraEnv,
  type InfraFilterPatch,
  type InfraFilters,
  type InfraStack,
} from "../types/filters";

function parseEnv(raw: string | null): InfraEnv {
  return INFRA_ENV_VALUES.includes(raw as InfraEnv)
    ? (raw as InfraEnv)
    : "sandbox";
}

function defaultStackFor(env: InfraEnv): InfraStack {
  return env === "sandbox" ? "be" : "fe";
}

function parseStack(raw: string | null, env: InfraEnv): InfraStack {
  return INFRA_STACK_VALUES.includes(raw as InfraStack)
    ? (raw as InfraStack)
    : defaultStackFor(env);
}

/** URL state centralizado de `/infraestructura`. `patchFilters` usa la forma
 *  funcional de `setSp` (peculiaridad #6 del CLAUDE.md del proyecto) —
 *  imprescindible cuando varios sub-componentes despachan updates en el
 *  mismo tick (tabs + selección de slug + drawer). Nunca leemos `sp` del
 *  closure para computar el próximo valor. */
export function useInfraFilters() {
  const [sp, setSp] = useSearchParams();

  const filters: InfraFilters = useMemo(() => {
    const env = parseEnv(sp.get("env"));
    return {
      env,
      stack: parseStack(sp.get("stack"), env),
      slug: sp.get("slug") ?? null,
      drawer: sp.get("drawer") ?? null,
      q: sp.get("q") ?? "",
      leased: sp.get("leased") === "1",
      tab: sp.get("tab") ?? null,
    };
  }, [sp]);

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

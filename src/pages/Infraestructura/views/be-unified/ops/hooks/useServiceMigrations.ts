import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { getServiceMigrations } from "../../../../../../api/managementClient";

/** Live drift de UN backend. Endpoint CARO (~4s, levanta contenedor
 *  efímero). NO se pollea — sólo fetch cuando el user apreta "Cargar drift
 *  en vivo" (drawer arranca con `enabled=false`).
 *
 *  El flag `refresh=true` (ignora cache 60s del hook) se pasa via `useRef`
 *  mutable, NO en la queryKey. Meterlo en la key partiría el cache en dos
 *  entradas y perdería la lectura ya cacheada. El `queryFn` consume el
 *  ref y lo baja a `false` inmediatamente. */
export function useServiceMigrations(slug: string, enabled: boolean) {
  const refreshRef = useRef(false);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["getServiceMigrations", slug],
    queryFn: () => {
      const shouldRefresh = refreshRef.current;
      refreshRef.current = false;
      return getServiceMigrations(slug, { refresh: shouldRefresh });
    },
    enabled,
    // Sin refetchInterval: endpoint caro, manual only.
    staleTime: 2 * 60 * 1000,
    // El fetch demora ~4s pero puede tardar hasta 15s si el hook está
    // lento. No mostramos error prematuro — el default axios (15s) alcanza.
    refetchOnWindowFocus: false,
  });

  const refetchFresh = useCallback(() => {
    refreshRef.current = true;
    qc.invalidateQueries({ queryKey: ["getServiceMigrations", slug] });
  }, [qc, slug]);

  return { query, refetchFresh };
}

import { useQuery } from "@tanstack/react-query";
import { getProdStatus } from "../../../../../api/managementClient";

/** Estado prod de todos los backends. El endpoint es BARATO (sólo lee SQLite
 *  + `.deploy-history`) — polleable a 30s como pide el plan #2528. Focus
 *  refetch para que al volver a la pestaña la vista esté fresca.
 *
 *  `remote_reachable=false` viene en el response cuando el hook de .1 no
 *  responde; el consumer muestra un banner + tabla siguen visibles porque
 *  las filas conservan `promotions` (historial local). */
export function useProdStatus() {
  return useQuery({
    queryKey: ["getProdStatus"],
    queryFn: getProdStatus,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
}

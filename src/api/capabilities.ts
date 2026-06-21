/** Hook para consumir el catálogo cerrado de capabilities del MCP.
 *
 *  Las capabilities están hardcoded en el enum `Capability` del backend
 *  (`mcp_server.capabilities`). El endpoint `/api/management/capabilities`
 *  expone slug + descripción para feedear el multi-select del CreateTeamModal
 *  y el form de creación de team_kinds custom (Fase 7). */
import { useQuery } from "@tanstack/react-query";
import { mcp } from "./managementClient";

export interface CapabilityInfo {
  slug: string;
  description: string;
}

const STALE_MS = 10 * 60 * 1000; // catálogo cerrado, cambia sólo con deploy

export function useCapabilities() {
  return useQuery({
    queryKey: ["getListarCapabilities"],
    queryFn: async () => (
      await mcp.get<CapabilityInfo[]>("/api/management/capabilities")
    ).data,
    staleTime: STALE_MS,
  });
}

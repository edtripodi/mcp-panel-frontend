/** Hook + helpers para consumir el catálogo data-driven de team_kinds.
 *
 *  Tras Fase 2/3 del plan_teams_kinds_dinamicos, los kinds viven en la
 *  tabla `team_kind` del MCP y se exponen vía `GET /api/management/team_kinds`.
 *  Reusable por TeamsPage (filter, create), AddMemberModal y la
 *  ConfiguracionPage (Fase 7). */
import { useQuery } from "@tanstack/react-query";
import { mcp } from "./managementClient";
import { TeamKind } from "./types";

/** Cache por 60s — el listado cambia muy ocasionalmente (sólo cuando un
 *  admin edita en ConfiguracionPage). */
const STALE_MS = 60_000;

export function useTeamKinds() {
  return useQuery({
    queryKey: ["getListarTeamKinds"],
    queryFn: async () => (
      await mcp.get<TeamKind[]>("/api/management/team_kinds")
    ).data,
    staleTime: STALE_MS,
  });
}

/** Helper para encontrar un kind por slug en el array que devuelve el hook. */
export function findTeamKind(
  kinds: TeamKind[] | undefined, slug: string,
): TeamKind | undefined {
  return (kinds ?? []).find((k) => k.slug === slug);
}

/** Friendly label de un kind. Falls back al slug si los kinds aún no
 *  cargaron o el slug no existe. */
export function teamKindLabel(
  kinds: TeamKind[] | undefined, slug: string,
): string {
  return findTeamKind(kinds, slug)?.name ?? slug;
}

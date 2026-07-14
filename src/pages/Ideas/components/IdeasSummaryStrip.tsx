import { Chip } from "@heroui/chip";
import { Skeleton } from "@heroui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import {
  IDEA_STATUS_VALUES,
  type IdeasSummaryByStatus,
  type IdeaStatus,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import type { IdeaFilters } from "../types/filters";
import { STATUS_COLOR, STATUS_LABEL } from "../utils/ideaChipColors";

export interface IdeasSummaryStripProps {
  filters: IdeaFilters;
  onPatch: (patch: Partial<IdeaFilters>) => void;
}

/** Strip de counts agregados por status para `/ideas`. Fetch aparte del
 *  listado principal contra `GET /api/management/ideas/summary_by_status`
 *  (FR MCP #1936): 1 request agregado en lugar de 5 fan-out
 *  `?status=<x>&page_size=1`. Los chips son clickeables — al seleccionar
 *  uno se aplica el filter `status` en URL; "Todos" limpia el filter.
 *
 *  El summary refleja el contexto de filtros del listado (fe_project_slug +
 *  owner_team_role_slug) pero excluye el propio `status` — mismo criterio
 *  que `PlansSummaryTable`. */
export function IdeasSummaryStrip({
  filters, onPatch,
}: IdeasSummaryStripProps) {
  // Contexto para el summary: mismos filtros de contexto que el listado
  // (fe_project_slug + owner_team_role_slug) sin el propio `status` — el
  // endpoint no acepta status igual, pero mantenemos la exclusión explícita
  // para consistencia con el criterio compartido de summary strips.
  const params = useMemo(() => {
    const p: Record<string, string> = {};
    if (filters.fe_project_slug) p.fe_project_slug = filters.fe_project_slug;
    if (filters.owner_team_role_slug) {
      p.owner_team_role_slug = filters.owner_team_role_slug;
    }
    return p;
  }, [filters.fe_project_slug, filters.owner_team_role_slug]);

  const queryKey = useMemo(() => JSON.stringify(params), [params]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getIdeasSummaryByStatus", queryKey],
    queryFn: async () => {
      const { data } = await mcp.get<IdeasSummaryByStatus>(
        "/api/management/ideas/summary_by_status",
        { params },
      );
      return data;
    },
    staleTime: 20_000,
    // Refetch alineado al polling del listado (IdeasTable/IdeasCards) para
    // que los counts sigan a las ideas creadas desde el chat IA.
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });

  const activeStatus = filters.status;
  const total = data?.total ?? 0;

  const handleSelectStatus = (status: IdeaStatus | "") => {
    if (status === activeStatus) return;
    onPatch({ status });
  };

  if (error) {
    return (
      <div className="flex-shrink-0">
        <ApiErrorMessage error={error} />
      </div>
    );
  }

  if (isLoading && !data) {
    return (
      <div className="flex-shrink-0 flex items-center gap-2 flex-wrap">
        <Skeleton className="rounded-full">
          <div className="h-7 w-20" />
        </Skeleton>
        {IDEA_STATUS_VALUES.map((s) => (
          <Skeleton key={s} className="rounded-full">
            <div className="h-7 w-24" />
          </Skeleton>
        ))}
      </div>
    );
  }

  return (
    <div
      className="flex-shrink-0 flex items-center gap-2 flex-wrap"
      role="tablist"
      aria-label="Filtrar por estado de la idea"
    >
      <AppTooltip
        variant="action"
        title={activeStatus === "" ? "Mostrando todas" : "Limpiar filtro de estado"}
      >
        <Chip
          as="button"
          type="button"
          role="tab"
          aria-selected={activeStatus === ""}
          onClick={() => handleSelectStatus("")}
          size="sm"
          variant={activeStatus === "" ? "flat" : "bordered"}
          color="default"
          className="cursor-pointer"
        >
          Todas · <span className="tabular-nums font-medium">{total}</span>
        </Chip>
      </AppTooltip>

      {IDEA_STATUS_VALUES.map((s) => {
        const count = data?.[s] ?? 0;
        const isActive = activeStatus === s;
        return (
          <AppTooltip
            key={s}
            variant="action"
            title={isActive ? `Quitar filtro "${STATUS_LABEL[s]}"` : `Filtrar por "${STATUS_LABEL[s]}"`}
          >
            <Chip
              as="button"
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectStatus(isActive ? "" : s)}
              size="sm"
              variant={isActive ? "flat" : "bordered"}
              color={STATUS_COLOR[s]}
              className="cursor-pointer"
            >
              {STATUS_LABEL[s]} · <span className="tabular-nums font-medium">{count}</span>
            </Chip>
          </AppTooltip>
        );
      })}
    </div>
  );
}

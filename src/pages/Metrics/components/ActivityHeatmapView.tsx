import { Card, CardBody } from "@heroui/card";
import { Spinner } from "@heroui/spinner";
import { type DateValue, getLocalTimeZone, today } from "@internationalized/date";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { mcp } from "../../../api/managementClient";
import type { ActivityHeatmap } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { ActivityHeatmapByDevList } from "./ActivityHeatmapByDevList";
import {
  ActivityHeatmapFilters,
  type ActivityHeatmapFiltersState,
} from "./ActivityHeatmapFilters";
import { ActivityHeatmapMatrix } from "./ActivityHeatmapMatrix";
import {
  ActivityHeatmapTabs,
  type ActivityHeatmapView as ActivityHeatmapViewTab,
} from "./ActivityHeatmapTabs";

/** TZ fija para bucketización (decisión congelada #3, plan #1414). Consistente
 *  con `formatDateTime.ts`, `formatDeadline.ts` y `ganttScale.ts`. */
const HEATMAP_TZ = "America/Argentina/Buenos_Aires";

function buildDefaultFilters(): ActivityHeatmapFiltersState {
  const todayLocal = today(getLocalTimeZone());
  const since: DateValue = todayLocal.subtract({ days: 30 });
  const until: DateValue = todayLocal;
  return {
    since,
    until,
    scopeType: "",
    scopeId: "",
    devOrTeam: { mode: "dev", devEmail: "" },
  };
}

interface QueryParams {
  since?: string;
  until?: string;
  scope_type?: string;
  scope_id?: string;
  dev_email?: string;
  team_role_slug?: string;
  tz: string;
}

function filtersToParams(filters: ActivityHeatmapFiltersState): QueryParams {
  const params: QueryParams = { tz: HEATMAP_TZ };
  if (filters.since) params.since = filters.since.toString();
  if (filters.until) params.until = filters.until.toString();
  if (filters.scopeType && filters.scopeId) {
    params.scope_type = filters.scopeType;
    params.scope_id = filters.scopeId;
  }
  if (filters.devOrTeam.mode === "dev" && filters.devOrTeam.devEmail) {
    params.dev_email = filters.devOrTeam.devEmail;
  } else if (filters.devOrTeam.mode === "team" && filters.devOrTeam.teamSlug) {
    params.team_role_slug = filters.devOrTeam.teamSlug;
  }
  return params;
}

/** Heatmap día-de-semana × hora de actividad de los devs (feature #1374).
 *  Consume `GET /api/management/reports/activity-heatmap`. Renderiza matriz
 *  7×24 + marginals + drill-down por dev. */
export function ActivityHeatmapView() {
  const { has } = useWorkspace();
  const canSeeCrossDev = has("manage_devs");

  const [filters, setFilters] = useState<ActivityHeatmapFiltersState>(
    buildDefaultFilters,
  );

  const [activeTab, setActiveTab] = useState<ActivityHeatmapViewTab>("total");

  const patch = useCallback(
    (p: Partial<ActivityHeatmapFiltersState>) =>
      setFilters((prev) => ({ ...prev, ...p })),
    [],
  );

  const params = useMemo(() => filtersToParams(filters), [filters]);

  const query = useQuery({
    queryKey: [
      "getActivityHeatmap",
      params.since ?? null,
      params.until ?? null,
      params.scope_type ?? null,
      params.scope_id ?? null,
      params.dev_email ?? null,
      params.team_role_slug ?? null,
      params.tz,
    ],
    queryFn: async () => (
      await mcp.get<ActivityHeatmap>(
        "/api/management/reports/activity-heatmap",
        { params },
      )
    ).data,
    enabled: !!params.since && !!params.until,
    placeholderData: keepPreviousData,
  });

  const data: ActivityHeatmap | null = query.data ?? null;
  const showSpinner = query.isLoading;
  const error = query.error;

  const hasActiveDevFilter =
    filters.devOrTeam.mode === "dev" && filters.devOrTeam.devEmail !== "";

  const effectiveTab: ActivityHeatmapViewTab = hasActiveDevFilter
    ? "total"
    : activeTab;

  return (
    <div className="space-y-4">
      <ActivityHeatmapFilters filters={filters} onPatch={patch} />

      {!canSeeCrossDev && (
        <p className="text-xs text-default-500">
          Sin capability <code>manage_devs</code>: el backend va a limitar
          los resultados a tu propia actividad (self-only).
        </p>
      )}

      {showSpinner && (
        <div className="py-8 flex justify-center">
          <Spinner size="sm" label="Calculando heatmap…" />
        </div>
      )}

      {error && <ApiErrorMessage error={error} />}

      {data && data.total_events === 0 && (
        <Card shadow="sm">
          <CardBody>
            <p className="text-default-500 text-sm">
              Sin actividad registrada en el rango seleccionado.
            </p>
          </CardBody>
        </Card>
      )}

      {data && data.total_events > 0 && (
        <>
          <ActivityHeatmapTabs
            value={effectiveTab}
            onChange={setActiveTab}
            showPorDev={!hasActiveDevFilter}
          />

          {effectiveTab === "total" && (
            <Card shadow="sm">
              <CardBody>
                <ActivityHeatmapMatrix data={data} />
              </CardBody>
            </Card>
          )}

          {effectiveTab === "por_dev" && (
            <ActivityHeatmapByDevList data={data} />
          )}
        </>
      )}
    </div>
  );
}

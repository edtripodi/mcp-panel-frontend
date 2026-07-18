import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { mcp } from "../../../api/managementClient";
import type { ActivityHeatmap } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { ActivityHeatmapMatrix } from "../../Metrics/components/ActivityHeatmapMatrix";
import { ymdToIsoSince, ymdToIsoUntil } from "../utils/dateRange";

const HEATMAP_TZ = "America/Argentina/Buenos_Aires";

function sevenDaysAgoYmd(now: number = Date.now()): string {
  const d = new Date(now - 6 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function todayYmd(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export interface HeatmapWeekCardProps {
  /** YYYY-MM-DD desde (inclusive). "" = default 7 días atrás. */
  desde: string;
  /** YYYY-MM-DD hasta (inclusive). "" = hoy. */
  hasta: string;
}

/** Heatmap agregado sin filtro por dev, período configurable desde el
 *  header del dashboard. Server-side bucketizado en TZ ARG. */
export function HeatmapWeekCard({ desde, hasta }: HeatmapWeekCardProps) {
  const effectiveDesde = desde || sevenDaysAgoYmd();
  const effectiveHasta = hasta || todayYmd();

  const since = useMemo(() => ymdToIsoSince(effectiveDesde), [effectiveDesde]);
  const until = useMemo(() => ymdToIsoUntil(effectiveHasta), [effectiveHasta]);

  const q = useQuery({
    queryKey: ["home-heatmap-week", since, until],
    queryFn: async () =>
      (
        await mcp.get<ActivityHeatmap>(
          "/api/management/reports/activity-heatmap",
          { params: { since, until, tz: HEATMAP_TZ } },
        )
      ).data,
    staleTime: 300_000,
    enabled: !!since && !!until,
  });

  const daysCount = useMemo(() => {
    const from = new Date(effectiveDesde);
    const to = new Date(effectiveHasta);
    if (isNaN(from.getTime()) || isNaN(to.getTime())) return null;
    return Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000) + 1);
  }, [effectiveDesde, effectiveHasta]);

  return (
    <Card shadow="sm" className="flex flex-col h-full min-h-[220px]">
      <CardHeader className="flex flex-col items-start gap-1 flex-shrink-0">
        <div className="flex items-center gap-2 w-full">
          <CalendarClock size={16} className="text-default-500" />
          <h2 className="text-base font-semibold text-foreground">
            Actividad{daysCount != null ? ` · ${daysCount}d` : ""}
          </h2>
          {q.data && (
            <Chip size="sm" variant="flat" className="ml-1">
              {q.data.total_events} eventos
            </Chip>
          )}
          <Link
            to="/metrics?view=activity"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Drill-down <ArrowUpRight size={12} />
          </Link>
        </div>
        <p className="text-xs text-default-500">
          Heatmap día × hora del equipo, bucketizado en TZ ARG.
        </p>
      </CardHeader>
      <CardBody className="pt-0 flex-1 min-h-0 overflow-auto">
        {q.isLoading && (
          <div className="flex items-center gap-2 text-default-500">
            <Spinner size="sm" />
            <span className="text-sm">Calculando heatmap…</span>
          </div>
        )}
        {q.error && <ApiErrorMessage error={q.error} />}
        {q.data && q.data.total_events === 0 && (
          <p className="text-sm text-default-500">
            Sin actividad en los últimos 7 días.
          </p>
        )}
        {q.data && q.data.total_events > 0 && (
          <ActivityHeatmapMatrix data={q.data} compact />
        )}
      </CardBody>
    </Card>
  );
}

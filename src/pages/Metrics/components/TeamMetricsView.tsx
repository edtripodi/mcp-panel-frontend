import { Divider } from "@heroui/divider";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { TeamMetrics } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectTeam } from "../../../components/SelectTeam";
import { formatDurationSeconds } from "../utils/formatDuration";
import { StatCard } from "./StatCard";

export interface TeamMetricsViewProps {
  teamSlug: string;
  onChangeTeam: (slug: string) => void;
}

export function TeamMetricsView({
  teamSlug, onChangeTeam,
}: TeamMetricsViewProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getTeamMetrics", teamSlug],
    queryFn: async () => (
      await mcp.get<TeamMetrics>(`/api/management/metrics/teams/${teamSlug}`)
    ).data,
    enabled: teamSlug !== "",
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <SelectTeam
          value={teamSlug}
          onChange={onChangeTeam}
          description="Métricas agregadas del team. Acceso: ser miembro del team o capability manage_teams."
        />
      </div>

      {!teamSlug && (
        <p className="text-default-500 text-sm">
          Seleccioná un team para ver sus métricas.
        </p>
      )}

      {teamSlug && isLoading && (
        <Spinner size="sm" label="Cargando métricas del team…" />
      )}
      {teamSlug && error && <ApiErrorMessage error={error} />}

      {data && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-foreground">
            {data.team_role_name ?? data.team_role_slug}
            {data.team_role_name && (
              <span className="ml-2 text-sm font-normal text-default-500">
                <code>{data.team_role_slug}</code>
              </span>
            )}
          </h3>

          <div>
            <p className="text-xs font-semibold text-default-500 uppercase mb-2">
              Composición y workload
            </p>
            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
              <div className="col-span-4 md:col-span-4 xl:col-span-3">
                <StatCard
                  label="Miembros"
                  value={data.member_count}
                  description="Devs en el team."
                />
              </div>
              <div className="col-span-4 md:col-span-4 xl:col-span-3">
                <StatCard
                  label="Bugs abiertos"
                  value={data.bugs_open}
                  description="Status open dirigidos al team."
                />
              </div>
              <div className="col-span-4 md:col-span-4 xl:col-span-3">
                <StatCard
                  label="En progreso"
                  value={data.bugs_in_progress}
                  badge={
                    data.bugs_in_progress > 0
                      ? { text: "activo", color: "primary" }
                      : undefined
                  }
                />
              </div>
              <div className="col-span-4 md:col-span-4 xl:col-span-3">
                <StatCard
                  label="Vencidos"
                  value={data.bugs_overdue}
                  badge={
                    data.bugs_overdue > 0
                      ? { text: "atención", color: "danger" }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>

          <Divider />

          <div>
            <p className="text-xs font-semibold text-default-500 uppercase mb-2">
              Tiempos promedio (desde PlanEvents)
            </p>
            <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
              <div className="col-span-4 md:col-span-4 xl:col-span-6">
                <StatCard
                  label="Tiempo promedio para claim"
                  value={formatDurationSeconds(data.avg_time_to_claim_sec)}
                  description={
                    data.samples_claim > 0
                      ? `Promedio sobre ${data.samples_claim} plan(s) con eventos created → claimed/assigned.`
                      : "Sin samples — todavía no hay plans con eventos para promediar."
                  }
                />
              </div>
              <div className="col-span-4 md:col-span-4 xl:col-span-6">
                <StatCard
                  label="Tiempo promedio para fix"
                  value={formatDurationSeconds(data.avg_time_to_fix_sec)}
                  description={
                    data.samples_fix > 0
                      ? `Promedio sobre ${data.samples_fix} plan(s) con eventos claimed/assigned → fixed.`
                      : "Sin samples."
                  }
                />
              </div>
            </div>
          </div>

          <p className="text-xs text-default-400 italic">
            Las métricas de tiempo se computan in-memory desde PlanEvents en
            cada request — para teams con miles de plans puede tardar.
          </p>
        </div>
      )}
    </div>
  );
}

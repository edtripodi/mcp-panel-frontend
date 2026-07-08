import { Card, CardBody, CardHeader } from "@heroui/card";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../../api/managementClient";
import type { DevMetrics } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { StatCard } from "../../../Metrics/components/StatCard";

export interface WorkloadCardProps {
  devId: number;
  /** Pasado al `<Card>` interno — útil para wire-up en grids (`h-full`,
   *  `col-span-*`) sin tener que envolver la card externa. */
  className?: string;
}

export function WorkloadCard({ devId, className }: WorkloadCardProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevMetrics", devId],
    queryFn: async () => (
      await mcp.get<DevMetrics>(`/api/management/metrics/devs/${devId}`)
    ).data,
  });

  return (
    <Card shadow="sm" className={className}>
      <CardHeader className="text-sm font-semibold text-foreground">
        Workload (snapshot)
      </CardHeader>
      <CardBody>
        {isLoading ? (
          <Spinner size="sm" label="Cargando workload…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !data ? (
          <p className="text-sm text-default-500">No hay datos de workload.</p>
        ) : (
          <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Asignados"
                value={data.assigned_now}
                description="Plans activos asignados directamente."
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="En progreso"
                value={data.in_progress}
                description="Subset con status in_progress."
                badge={data.in_progress > 0
                  ? { text: "activo", color: "primary" } : undefined}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Vencidos"
                value={data.overdue}
                description="Deadline pasado y status no-terminal."
                badge={data.overdue > 0
                  ? { text: "atención", color: "danger" } : undefined}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Claimed sin start"
                value={data.claimed_unstarted}
                description='Tomados sin "start_work" todavía.'
                badge={data.claimed_unstarted > 0
                  ? { text: "arrancar", color: "warning" } : undefined}
              />
            </div>
            <div className="col-span-4 md:col-span-8 xl:col-span-12">
              <StatCard
                label="Unread team"
                value={data.unread_team}
                description="Bugs en sus teams sin claim aún (esperan a alguien)."
                badge={data.unread_team > 0
                  ? { text: "team-routed", color: "warning" } : undefined}
              />
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

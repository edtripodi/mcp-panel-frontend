import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../api/managementClient";
import type { DevMetrics, LocalDev } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { SelectAssignee } from "../../../components/SelectAssignee";
import { StatCard } from "./StatCard";

export interface DevMetricsViewProps {
  /** Email del dev a inspeccionar. Vacío = ningún dev seleccionado. */
  devEmail: string;
  onChangeDev: (email: string) => void;
}

export function DevMetricsView({
  devEmail, onChangeDev,
}: DevMetricsViewProps) {
  // Resolvemos email → dev_id buscando en la lista de devs (que ya está
  // cacheada por SelectAssignee).
  const { data: devsList } = useQuery({
    queryKey: ["getListarLocalDevsAutocomplete", false, undefined],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs", {
        params: { enabled: "true" },
      })
    ).data,
    staleTime: 60_000,
  });

  const devId = useMemo(() => {
    if (!devEmail) return null;
    const dev = (devsList ?? []).find((d) => d?.email === devEmail);
    return dev?.id ?? null;
  }, [devEmail, devsList]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevMetrics", devId],
    queryFn: async () => (
      await mcp.get<DevMetrics>(`/api/management/metrics/devs/${devId}`)
    ).data,
    enabled: devId != null,
    // Workload counters cambian con cada claim/assign — refrescamos
    // periódicamente para que el dashboard no quede stale.
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <SelectAssignee
          value={devEmail}
          onChange={onChangeDev}
          label="Dev"
          description="Workload counters del dev — snapshot actual. Cross-dev requiere capability manage_devs."
        />
      </div>

      {devId == null && !devEmail && (
        <p className="text-default-500 text-sm">
          Seleccioná un dev para ver sus métricas. Por default vas a poder
          ver las tuyas; para inspeccionar a otro necesitás capability
          {" "}<code>manage_devs</code>.
        </p>
      )}

      {devEmail && devId == null && (
        <p className="text-default-500 text-sm">
          El email no matchea ningún dev habilitado del MCP.
        </p>
      )}

      {devId != null && isLoading && (
        <Spinner size="sm" label="Cargando workload…" />
      )}
      {devId != null && error && <ApiErrorMessage error={error} />}

      {data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-lg font-semibold text-foreground">
              {data.dev.name}
            </h3>
            <span className="text-xs text-default-500">{data.dev.email}</span>
            {data.dev.is_self && (
              <Chip size="sm" variant="flat" color="primary">vos</Chip>
            )}
          </div>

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
                badge={
                  data.in_progress > 0
                    ? { text: "activo", color: "primary" }
                    : undefined
                }
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Vencidos"
                value={data.overdue}
                description="Con deadline pasado y status no-terminal."
                badge={
                  data.overdue > 0
                    ? { text: "atención", color: "danger" }
                    : undefined
                }
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Claimed sin start"
                value={data.claimed_unstarted}
                description='Tomados pero sin "start_work" todavía.'
                badge={
                  data.claimed_unstarted > 0
                    ? { text: "arrancar", color: "warning" }
                    : undefined
                }
              />
            </div>
            <div className="col-span-4 md:col-span-8 xl:col-span-12">
              <StatCard
                label="Unread team"
                value={data.unread_team}
                description="Bugs en sus teams sin claim aún (esperan a alguien)."
                badge={
                  data.unread_team > 0
                    ? { text: "team-routed", color: "warning" }
                    : undefined
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

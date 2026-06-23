import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../../api/managementClient";
import type { DevLlmUsageRow } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { StatCard } from "../../../Metrics/components/StatCard";
import { formatUsd } from "../../../Metrics/utils/formatDuration";

export interface LlmUsageCardProps {
  devId: number;
}

export function LlmUsageCard({ devId }: LlmUsageCardProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getDevLlmUsage", devId],
    queryFn: async () => (
      await mcp.get<DevLlmUsageRow>(`/api/management/devs/${devId}/usage`)
    ).data,
    // LiteLLM async update — refresh moderado.
    refetchInterval: 120_000,
    refetchIntervalInBackground: false,
  });

  return (
    <Card shadow="sm">
      <CardHeader className="text-sm font-semibold text-foreground">
        Uso LLM (gateway LiteLLM)
      </CardHeader>
      <CardBody className="space-y-3">
        {isLoading ? (
          <Spinner size="sm" label="Cargando uso LLM…" />
        ) : error ? (
          <ApiErrorMessage error={error} />
        ) : !data ? (
          <p className="text-sm text-default-500">No hay datos de uso LLM.</p>
        ) : !data.has_key ? (
          <p className="text-sm text-default-500">
            El dev aún no tiene virtual-key configurada en el gateway.
          </p>
        ) : (
          <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="Gasto actual"
                value={formatUsd(data.spend)}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="Cap configurado"
                value={
                  data.max_budget != null
                    ? formatUsd(data.max_budget)
                    : "Sin cap"
                }
                description={data.budget_duration
                  ? `Período: ${data.budget_duration}` : undefined}
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-4">
              <StatCard
                label="% usado"
                value={
                  data.spend_pct != null
                    ? `${data.spend_pct.toFixed(0)}%`
                    : "—"
                }
                badge={
                  data.spend_pct != null && data.spend_pct >= 90
                    ? { text: "tope", color: "danger" }
                    : data.spend_pct != null && data.spend_pct >= 70
                      ? { text: "alerta", color: "warning" }
                      : undefined
                }
              />
            </div>
          </div>
        )}
        {data?.has_key && (
          <div className="flex items-center gap-2">
            <Chip size="sm" variant="flat" color="success">key activa</Chip>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

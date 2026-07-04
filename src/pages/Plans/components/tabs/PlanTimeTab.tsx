import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { mcp } from "../../../../api/managementClient";
import type { LocalDev, PlanTimeAggregate } from "../../../../api/types";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { CopyButton } from "../../../../components/CopyButton";
import { formatDurationSeconds } from "../../utils/formatDateTime";

export interface PlanTimeTabProps {
  planId: number;
}

export function PlanTimeTab({ planId }: PlanTimeTabProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["getPlanTime", planId],
    queryFn: async () => (
      await mcp.get<PlanTimeAggregate>(
        `/api/management/metrics/plans/${planId}/time`,
      )
    ).data,
  });

  // Resolver dev_id → nombre. El endpoint solo trae email.
  const { data: devsList } = useQuery({
    queryKey: ["getListarDevsResolver"],
    queryFn: async () => (
      await mcp.get<LocalDev[]>("/api/management/devs")
    ).data,
    staleTime: 5 * 60 * 1000,
  });
  const devsById = useMemo(() => {
    const map = new Map<number, LocalDev>();
    for (const d of devsList ?? []) {
      if (d) map.set(d.id, d);
    }
    return map;
  }, [devsList]);

  if (isLoading) return <Spinner size="sm" label="Cargando tiempo…" />;
  if (error) return <ApiErrorMessage error={error} />;
  if (!data) {
    return (
      <p className="text-default-500">
        No hay datos de tiempo para este plan.
      </p>
    );
  }

  const totalSeconds = data.totals?.active_seconds ?? 0;
  const sessions = data.totals?.sessions ?? 0;
  const byDev = (data.by_dev ?? []).filter(Boolean);
  const byAttr = data.by_attribution;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <CopyButton
          text={buildTimeText(data, devsById)}
          label="Copiar tiempo"
          tooltip="Copiar el desglose de tiempo del plan"
        />
      </div>
      <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
        <Metric
          label="Tiempo total"
          value={formatDurationSeconds(totalSeconds)}
        />
        <Metric label="Sesiones" value={String(sessions)} />
      </div>

      {byDev.length > 0 && (
        <>
          <Divider />
          <div>
            <p className="text-xs font-semibold text-default-500 uppercase mb-2">
              Desglose por dev
            </p>
            <ul className="space-y-1">
              {byDev.map((row) => {
                const devName = devsById.get(row.dev_id)?.name;
                return (
                  <li
                    key={row.dev_id}
                    className="flex items-center justify-between border-b border-default-200 py-2 last:border-b-0"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm">
                        {devName ?? row.email ?? "Dev desconocido"}
                      </span>
                      {devName && row.email && (
                        <span className="text-xs text-default-500">
                          {row.email}
                        </span>
                      )}
                      <span className="text-xs text-default-500">
                        {row.sessions} sesión{row.sessions === 1 ? "" : "es"}
                      </span>
                    </div>
                    <span className="text-xs text-default-700 font-medium">
                      {formatDurationSeconds(row.active_seconds)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {byAttr && (
        <>
          <Divider />
          <div>
            <p className="text-xs font-semibold text-default-500 uppercase mb-2">
              Atribución
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Chip size="sm" variant="flat" color="success">
                explícito: {byAttr.explicit}
              </Chip>
              <Chip size="sm" variant="flat" color="default">
                por scope: {byAttr.by_scope}
              </Chip>
              <Chip size="sm" variant="flat" color="default">
                por archivos: {byAttr.by_files}
              </Chip>
            </div>
          </div>
        </>
      )}

      {data.source && (
        <p className="text-xs text-default-400 italic">
          Fuente: {data.source}.
        </p>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="col-span-4 md:col-span-4 xl:col-span-4 bg-default-50 rounded-md p-4">
      <p className="text-xs text-default-500 mb-1">{label}</p>
      <p className="text-2xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

function buildTimeText(
  data: PlanTimeAggregate,
  devsById: Map<number, LocalDev>,
): string {
  const lines: string[] = [];
  const totalSeconds = data.totals?.active_seconds ?? 0;
  const sessions = data.totals?.sessions ?? 0;
  lines.push(`Tiempo total: ${formatDurationSeconds(totalSeconds)}`);
  lines.push(`Sesiones: ${sessions}`);
  const byDev = (data.by_dev ?? []).filter(Boolean);
  if (byDev.length > 0) {
    lines.push("");
    lines.push("## Desglose por dev");
    for (const row of byDev) {
      const name = devsById.get(row.dev_id)?.name ?? row.email ?? "Dev desconocido";
      const emailSuffix = devsById.get(row.dev_id)?.name && row.email
        ? ` (${row.email})`
        : "";
      const splural = row.sessions === 1 ? "" : "es";
      lines.push(`- ${name}${emailSuffix} — ${row.sessions} sesión${splural} — ${formatDurationSeconds(row.active_seconds)}`);
    }
  }
  if (data.by_attribution) {
    lines.push("");
    lines.push("## Atribución");
    lines.push(`- Explícito: ${data.by_attribution.explicit}`);
    lines.push(`- Por scope: ${data.by_attribution.by_scope}`);
    lines.push(`- Por archivos: ${data.by_attribution.by_files}`);
  }
  if (data.source) {
    lines.push("");
    lines.push(`Fuente: ${data.source}`);
  }
  return lines.join("\n");
}

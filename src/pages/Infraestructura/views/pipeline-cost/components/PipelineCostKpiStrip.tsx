import { Chip } from "@heroui/chip";
import { StatCard } from "../../../../../components/StatCard";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import type { PipelineCostSummaryModel } from "../types/pipelineRunModel";
import { PlanRefLink } from "./PlanRefLink";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  model: PipelineCostSummaryModel;
}

/** Fila de KPIs del dashboard de costos.
 *
 *  Cuenta **plata primero, tickets después**: bugs son el 76% de los tickets
 *  pero el 35% del costo, así que un dashboard que arranque contando tickets
 *  cuenta la historia al revés.
 *
 *  El copy de alcance bajo el costo total no es decorativo: `totals` es el
 *  agregado del conjunto filtrado **completo** (no de la página) y está
 *  recortado por la ACL del caller — dos devs con el mismo filtro ven números
 *  distintos. El payload no trae con qué distinguirlo, así que lo único
 *  honesto que puede hacer el FE es decirlo. (FR pedida al BE: `totals.scope`.) */
export function PipelineCostKpiStrip({ model }: Props) {
  const { totals, timeComposition: time, duplicates } = model;

  return (
    <div className="flex-shrink-0 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      <StatCard
        size="compact"
        label="Costo total"
        value={formatUsd(totals.cost_usd)}
        description="Del filtro completo, no de la página · según tus permisos"
        badge={
          model.dedupe
            ? undefined
            : { text: "crudo", color: "warning" }
        }
      />
      <StatCard
        size="compact"
        label="Tickets"
        value={NUM_FMT.format(totals.runs)}
        description={describeKinds(totals.by_kind)}
      />
      <StatCard
        size="compact"
        label="Promedio por ticket"
        value={formatUsd(totals.avg_cost_usd)}
        description={`${NUM_FMT.format(totals.exec_count)} corridas de agente`}
      />
      <StatCard
        size="compact"
        label="Turnos"
        value={NUM_FMT.format(totals.turns)}
        description="Ida y vuelta con el modelo"
      />
      <StatCard
        size="compact"
        label="Cómputo real"
        value={formatDurationSeconds(time.agentS)}
        description={`de ${formatDurationSeconds(time.wallS)} de reloj`}
      />
      <StatCard
        size="compact"
        label="Espera"
        value={formatDurationSeconds(time.idleS)}
        description="Cola + humano contestando · no cuesta plata"
      />

      {duplicates.rows > 0 && (
        <div className="col-span-2 md:col-span-3 xl:col-span-6">
          <div className="bg-default-50 border border-divider rounded-md px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Chip size="sm" variant="flat" color="default">
              Costo fantasma
            </Chip>
            <span className="text-xs text-default-600">
              {NUM_FMT.format(duplicates.rows)} fila
              {duplicates.rows === 1 ? "" : "s"} duplicada
              {duplicates.rows === 1 ? "" : "s"} por el doble-registro del
              worker (<PlanRefLink planId={2367} />) —{" "}
              <span className="font-medium text-foreground tabular-nums">
                {formatUsd(duplicates.costUsd)}
              </span>{" "}
              ({duplicates.pctOfTotal.toFixed(1)}% del total).
            </span>
            <span className="text-xs text-default-500">
              {model.dedupe
                ? "Ya está descontado de las cifras de arriba."
                : "Está INCLUIDO en las cifras de arriba: el dedupe está apagado."}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/** "100 bugs · 44 features". Se arma desde `by_kind` en vez de hardcodear los
 *  dos kinds: si el backend sumara uno nuevo, aparece solo. */
function describeKinds(byKind: Record<string, { runs: number }>): string {
  const parts = Object.entries(byKind ?? {})
    .filter(([, v]) => (v?.runs ?? 0) > 0)
    .sort((a, b) => (b[1]?.runs ?? 0) - (a[1]?.runs ?? 0))
    .map(([kind, v]) => `${NUM_FMT.format(v.runs)} ${KIND_LABEL[kind] ?? kind}`);
  return parts.length > 0 ? parts.join(" · ") : "Sin corridas";
}

const KIND_LABEL: Record<string, string> = {
  bug: "bugs",
  feature_request: "features",
};

import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useState } from "react";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { StatCard } from "../../../components/StatCard";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../lib/formatDuration";
import { usePipelineRunDetail } from "../../Infraestructura/views/pipeline-cost/hooks/usePipelineRunDetail";
import { PipelineRunTimelineQualityBanner } from "../../Infraestructura/views/pipeline-cost/components/PipelineRunTimelineQualityBanner";
import {
  PipelineRunWaterfall,
  type PipelineWaterfallMode,
} from "../../Infraestructura/views/pipeline-cost/components/PipelineRunWaterfall";
import { PipelineRunQuestionsList } from "../../Infraestructura/views/pipeline-cost/components/PipelineRunQuestionsList";
import { OUTCOME_CHIP_PROPS } from "../../Infraestructura/views/pipeline-cost/utils/pipelineCostPalette";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  /** Plan del job. La telemetría del pipeline se indexa por **Plan**, no por
   *  job: un ticket con requeue tiene N jobs y una sola corrida económica. */
  planId: number;
}

/** Métricas de la corrida de UN ticket, para el tab "Métricas" del modal de
 *  detalle de un job del pipeline.
 *
 *  Reusa `usePipelineRunDetail` y el waterfall del panel de costos (#2406) en
 *  vez de reimplementarlos. **No** repite las secciones "Jobs" y "Eventos" del
 *  drawer de Infraestructura: acá el job ya es el sujeto del modal, y su
 *  timeline la muestra el tab "Corrida".
 *
 *  Ojo con la unidad: si el ticket pasó por triage → diseño → executor, los
 *  tres jobs comparten `plan_id` y por lo tanto **muestran las mismas
 *  métricas** — son tres etapas de la misma corrida, no tres corridas. El
 *  desglose por etapa del waterfall es el que separa qué gastó cada una. */
export function PipelineJobRunMetrics({ planId }: Props) {
  const { model, isLoading, error, isNotFound, isUnavailable } =
    usePipelineRunDetail(planId);
  const [mode, setMode] = useState<PipelineWaterfallMode>("stage");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="sm" label="Cargando métricas de la corrida…" />
      </div>
    );
  }

  // `404 run_not_found` NO es un error: el job existe pero el ticket no tiene
  // telemetría (corrida vieja, o nunca la registró). Un bloque rojo diría que
  // algo falló, y no falló nada.
  if (isNotFound) {
    return (
      <div className="p-6 text-center space-y-1">
        <p className="text-sm text-default-600">
          Este ticket no tiene métricas de pipeline registradas.
        </p>
        <p className="text-xs text-default-400">
          Sus corridas son anteriores al registro de telemetría, o nunca las
          ejecutó el bot.
        </p>
      </div>
    );
  }

  if (isUnavailable) {
    return (
      <div className="p-4">
        <div className="bg-default-50 border border-divider rounded-md p-3">
          <p className="text-sm text-default-700">
            Las tablas de pipeline no están disponibles en este entorno.
          </p>
        </div>
      </div>
    );
  }

  if (error != null || !model) {
    return (
      <div className="p-4">
        <ApiErrorMessage error={error} />
      </div>
    );
  }

  const { run } = model;
  const outcome = OUTCOME_CHIP_PROPS[run?.outcome ?? ""] ?? {
    color: "default" as const,
    variant: "flat" as const,
  };

  return (
    <div className="p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Chip size="sm" variant={outcome.variant} color={outcome.color}>
          {run?.outcome}
        </Chip>
        {model.isRunning && (
          <Chip size="sm" variant="flat" color="primary">
            en curso
          </Chip>
        )}
        {run?.service_slug && (
          <span className="text-xs text-default-500">{run.service_slug}</span>
        )}
        {run?.work_discarded === true && (
          <Chip size="sm" variant="bordered" color="warning">
            trabajo descartado
          </Chip>
        )}
        {run?.workers != null && run.workers > 1 && (
          <Chip size="sm" variant="flat" color="danger">
            {run.workers} workers
          </Chip>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <StatCard size="compact" label="Costo" value={formatUsd(run?.cost_usd)} />
        <StatCard
          size="compact"
          label="Cómputo"
          value={formatDurationSeconds(run?.agent_time_s)}
          description={`de ${formatDurationSeconds(run?.wall_time_s)} de reloj`}
        />
        <StatCard
          size="compact"
          label="Turnos"
          value={run?.turns == null ? "—" : NUM_FMT.format(run.turns)}
          description={run?.rounds == null ? undefined : `${run.rounds} rondas`}
        />
        <StatCard
          size="compact"
          label="Espera"
          value={formatDurationSeconds(run?.idle_time_s)}
          description={
            model.totalHumanWaitS > 0
              ? `${formatDurationSeconds(model.totalHumanWaitS)} de humano`
              : "cola + recreate"
          }
        />
      </div>

      <p className="text-[11px] text-default-400 leading-snug">
        Las métricas son del <strong>ticket completo</strong> (plan #{planId}),
        no de este job solo: triage, diseño y executor comparten corrida. El
        desglose de abajo separa qué consumió cada etapa.
      </p>

      <PipelineRunTimelineQualityBanner model={model} />

      {model.duplicateCount > 0 && (
        <p className="text-[11px] text-default-500">
          {model.duplicateCount} fila
          {model.duplicateCount === 1 ? "" : "s"} duplicada
          {model.duplicateCount === 1 ? "" : "s"} por el doble-registro del
          worker (#2367),{" "}
          <span className="tabular-nums">{formatUsd(model.duplicateCostUsd)}</span>.
          Se muestran atenuadas y no suman al costo.
        </p>
      )}

      <Section title="Fases">
        {model.canShowTimeline && (
          <div
            className="flex gap-1 mb-2"
            role="tablist"
            aria-label="Modo del waterfall"
          >
            <ModeTab
              active={mode === "stage"}
              onClick={() => setMode("stage")}
              label="Por etapa"
            />
            <ModeTab
              active={mode === "timeline"}
              onClick={() => setMode("timeline")}
              label="Cronología real"
            />
          </div>
        )}
        <PipelineRunWaterfall model={model} mode={mode} />
      </Section>

      <Section title="Preguntas a humanos">
        <PipelineRunQuestionsList
          segments={model.humanWaitSegments}
          totalWaitS={model.totalHumanWaitS}
        />
      </Section>
    </div>
  );
}

function ModeTab({
  active, onClick, label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`text-[11px] px-2 py-1 rounded-md transition-colors ${
        active
          ? "bg-default-200 text-default-700"
          : "bg-default-50 text-default-400 hover:bg-default-100"
      }`}
    >
      {label}
    </button>
  );
}

function Section({
  title, children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-default-500">
        {title}
      </h3>
      {children}
    </section>
  );
}

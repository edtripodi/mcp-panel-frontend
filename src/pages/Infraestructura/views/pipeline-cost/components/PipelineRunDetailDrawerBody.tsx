import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useState } from "react";
import { ApiErrorMessage } from "../../../../../components/ApiErrorMessage";
import { StatCard } from "../../../../../components/StatCard";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../../lib/formatDuration";
import { usePipelineRunDetail } from "../hooks/usePipelineRunDetail";
import { OUTCOME_CHIP_PROPS } from "../utils/pipelineCostPalette";
import { PipelineRunEventsList } from "./PipelineRunEventsList";
import { PipelineRunJobsList } from "./PipelineRunJobsList";
import { PipelineRunQuestionsList } from "./PipelineRunQuestionsList";
import { PipelineRunTimelineQualityBanner } from "./PipelineRunTimelineQualityBanner";
import { PlanRefLink } from "./PlanRefLink";
import {
  PipelineRunWaterfall,
  type PipelineWaterfallMode,
} from "./PipelineRunWaterfall";

const NUM_FMT = new Intl.NumberFormat("es-AR");

interface Props {
  planId: number;
}

/** Cuerpo del drawer de detalle de UN ticket.
 *
 *  A diferencia de una celda de tabla, **esta superficie SÍ puede hostear sus
 *  propios overlays locales** (un transcript de fase, por ejemplo): no es un
 *  fragmento de fila, es la vista de detalle. Mismo rol que
 *  `BeUnifiedDetailPanel`.
 *
 *  Se monta **condicionalmente** (no sólo `isOpen`) y con `key={planId}` desde
 *  el orquestador: sin eso, abrir otro ticket reusaría la instancia y el
 *  estado local —qué grupos están expandidos, qué modo de waterfall— se
 *  arrastraría del ticket anterior. */
export function PipelineRunDetailDrawerBody({ planId }: Props) {
  const { model, isLoading, error, isNotFound, isUnavailable } =
    usePipelineRunDetail(planId);
  const [mode, setMode] = useState<PipelineWaterfallMode>("stage");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner size="sm" label="Cargando detalle…" />
      </div>
    );
  }

  // `404 run_not_found` NO es un error: el ticket existe pero nunca pasó por
  // el pipeline. Un bloque rojo diría que algo falló, y no falló nada.
  if (isNotFound) {
    return (
      <div className="p-4 text-center space-y-1">
        <p className="text-sm text-default-600">
          Este ticket no tiene datos de pipeline registrados.
        </p>
        <p className="text-xs text-default-400">
          Nunca lo ejecutó el bot, o sus corridas son anteriores al registro de
          telemetría.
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

  // El resto de los errores (403 incluido) se muestran inline y el drawer
  // queda abierto: cerrarlo solo le sacaría al user la decisión.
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
        {/* El header del drawer dice "Ticket #N" pero es un `string` de la API
            del `InfraDetailDrawer` compartido. El salto a la ficha del plan va
            acá, en el cuerpo, en vez de volver ReactNode el título de un
            componente que usan otras tres vistas. */}
        <PlanRefLink
          planId={planId}
          label={`Ver la ficha del plan #${planId}`}
          className="text-xs ml-auto"
        />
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

      <PipelineRunTimelineQualityBanner model={model} />

      {model.duplicateCount > 0 && (
        <p className="text-[11px] text-default-500">
          {model.duplicateCount} fila
          {model.duplicateCount === 1 ? "" : "s"} duplicada
          {model.duplicateCount === 1 ? "" : "s"} por el doble-registro del
          worker (<PlanRefLink planId={2367} />),{" "}
          <span className="tabular-nums">{formatUsd(model.duplicateCostUsd)}</span>.
          Se muestran atenuadas y no suman al costo.
        </p>
      )}

      <Section title="Fases">
        {/* El tab del Modo B se OCULTA cuando el dato no lo soporta, no se
            deshabilita: un botón muerto invita a clickearlo y no explica nada.
            Mismo patrón que `showPorDev` de `ActivityHeatmapTabs`. */}
        {model.canShowTimeline && (
          <div className="flex gap-1 mb-2" role="tablist" aria-label="Modo del waterfall">
            <ModeTab active={mode === "stage"} onClick={() => setMode("stage")} label="Por etapa" />
            <ModeTab active={mode === "timeline"} onClick={() => setMode("timeline")} label="Cronología real" />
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

      <Section title="Jobs">
        <PipelineRunJobsList jobs={model.jobs} />
      </Section>

      <Section title="Eventos">
        <PipelineRunEventsList events={model.events} />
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

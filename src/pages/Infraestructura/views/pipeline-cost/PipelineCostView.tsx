import { Spinner } from "@heroui/spinner";
import { useState } from "react";
import { ApiErrorMessage } from "../../../../components/ApiErrorMessage";
import { PlansModal } from "../../../Plans/components/PlansModal";
import type { PlansModalView } from "../../../Plans/types/modalView";
import {
  formatDurationSeconds,
  formatUsd,
} from "../../../../lib/formatDuration";
import { InfraDetailDrawer } from "../../components/InfraDetailDrawer";
import { useInfraFilters } from "../../hooks/useInfraFilters";
import { PipelineRunDetailDrawerBody } from "./components/PipelineRunDetailDrawerBody";
import {
  buildPipelineRunDrawerKey,
  parsePipelineRunDrawerKey,
} from "./utils/pipelineRunDrawerKey";
import { PipelineCostBreakdownChart } from "./components/PipelineCostBreakdownChart";
import { PipelineCostDateRangeFilter } from "./components/PipelineCostDateRangeFilter";
import { PipelineCostDonut } from "./components/PipelineCostDonut";
import { PipelineCostKpiStrip } from "./components/PipelineCostKpiStrip";
import { PipelineCostOverTimeChart } from "./components/PipelineCostOverTimeChart";
import { PipelineCostProportionStrip } from "./components/PipelineCostProportionStrip";
import { PipelineCostTopRunsList } from "./components/PipelineCostTopRunsList";
import { PipelineCostViewTabs } from "./components/PipelineCostViewTabs";
import { PipelineRunsTab } from "./components/PipelineRunsTab";
import { OpenPlanDetailProvider } from "./components/PlanRefLink";
import { usePipelineCostSummary } from "./hooks/usePipelineCostSummary";
import { usePipelineRunFiltersUrl } from "./hooks/usePipelineRunFiltersUrl";
import type { PipelineCostSummaryModel } from "./types/pipelineRunModel";
import {
  modelPalette,
  servicePalette,
  stagePalette,
  TIME_COMPOSITION_PALETTE,
} from "./utils/pipelineCostPalette";

/** Orquestador de la tab "Costos" de `/infraestructura` (`?stack=pipeline`).
 *
 *  Trazabilidad económica y temporal del pipeline automático: qué gastó cada
 *  bug/feature que ejecutó el bot, en qué etapa, y cuánto de ese tiempo fue
 *  cómputo real vs. esperando a un humano.
 *
 *  Contrato SOLID de la vista (plan #2406):
 *  - Único que decide el 2-tab interno (`Resumen` | `Runs`).
 *  - Único que lee/escribe `filters.drawer` y hostea el `InfraDetailDrawer`.
 *    Ninguna celda de tabla ni ningún chart monta overlays: burbujean
 *    `onOpenRun(planId)` hasta acá.
 *  - Único que hostea el `PlansModal`. Son **dos superficies distintas sobre
 *    el mismo ticket** y conviven a propósito: la fila abre el desglose de
 *    costos (drawer, dato de esta vista), el `#id` abre la ficha del plan
 *    (modal, dato del catálogo) — mismo gesto que el `bug #N` de la tab
 *    Auto-fix de `/bugs`.
 *  - Los charts reciben el modelo por props y **nunca fetchean** (DIP) — mismo
 *    contrato que `FixJobCostDonut`, que no conoce TanStack Query. */
export function PipelineCostView() {
  const url = usePipelineRunFiltersUrl();
  const { filters: infraFilters, patchFilters: patchInfra } = useInfraFilters();
  const { model, isLoading, isFetching, error } = usePipelineCostSummary(
    url.filters,
    url.bucket,
  );

  // El drawer reusa el `?drawer=` compartido de la página en vez de un param
  // propio: así el `onChange` de las stack sub-tabs, que ya lo limpia, cierra
  // este drawer al cambiar de tab sin que haya que cablear nada.
  const openPlanId = parsePipelineRunDrawerKey(infraFilters.drawer);
  const openRun = (planId: number) =>
    patchInfra({ drawer: buildPipelineRunDrawerKey(planId) });
  const closeRun = () => patchInfra({ drawer: null });

  // La ficha del plan NO va a la URL: el `?drawer=` ya está tomado por el
  // desglose de costos y los dos pueden estar abiertos a la vez (se abre la
  // ficha desde adentro del drawer). State local, como en `BeUnifiedDetailPanel`.
  const [planModalView, setPlanModalView] = useState<PlansModalView>(null);
  const openPlanDetail = (planId: number) =>
    setPlanModalView({ kind: "detail", planId });

  return (
    // El provider envuelve TODA la vista, no sólo el árbol visible acá: los
    // filtros de la tab Runs se porteán al header de la página con un portal,
    // y el context viaja por el árbol de React, no por el del DOM.
    <OpenPlanDetailProvider onOpenPlan={openPlanDetail}>
    {/* `overflow-hidden` no es cosmético: el drawer cerrado se estaciona en
        `translate-x-full` — o sea, pegado al borde derecho de este wrapper y
        hacia afuera. Sin clip acá, el único ancestro que recorta es el root de
        la página, que clipea en su **padding box**: el `p-6` quedaba como una
        franja por la que se veía el borde y el header del drawer cerrado.
        Mismo `relative + overflow-hidden` que la col de detalle de
        FeUnifiedView. */}
    <div className="relative flex flex-col gap-3 flex-1 min-h-0 overflow-hidden">
      {error != null && (
        <div className="flex-shrink-0">
          <ApiErrorMessage error={error} />
        </div>
      )}

      {model && <PipelineCostKpiStrip model={model} />}

      <PipelineCostViewTabs
        value={url.view}
        onChange={url.setView}
        runsCount={model?.totals.runs ?? null}
        rightSlot={
          <PipelineCostDateRangeFilter
            filters={url.filters}
            onPatch={url.patchFilters}
          />
        }
      />

      {/* Cada tab resuelve su propio loading: la tabla tiene su query y no
          debe esperar a que el summary termine. */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {url.view === "table" ? (
          <PipelineRunsTab
            filters={url.filters}
            orderBy={url.orderBy}
            page={url.page}
            onPatchFilters={url.patchFilters}
            onClearFilters={url.clearFilters}
            onOrderByChange={url.setOrderBy}
            onPageChange={url.setPage}
            onOpenRun={openRun}
          />
        ) : isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="sm" label="Cargando costos…" />
          </div>
        ) : model ? (
          <DashboardTab
            model={model}
            isFetching={isFetching}
            onBucketChange={url.setBucket}
            onOpenRun={openRun}
          />
        ) : error != null ? null : (
          <p className="text-sm text-default-500 py-8 text-center">
            Sin datos de pipeline.
          </p>
        )}
      </div>

      {/* Montaje CONDICIONAL, no sólo `isOpen`, y con `key={planId}`: sin lo
          primero el body haría su query al entrar a la tab aunque no haya
          drawer abierto; sin lo segundo, abrir otro ticket reusaría la
          instancia y arrastraría el estado local del anterior (qué grupos
          están expandidos, qué modo de waterfall). */}
      <InfraDetailDrawer
        isOpen={openPlanId != null}
        onClose={closeRun}
        title={openPlanId == null ? "" : `Ticket #${openPlanId}`}
        subtitle="Desglose por etapa"
      >
        {openPlanId != null && (
          <PipelineRunDetailDrawerBody key={openPlanId} planId={openPlanId} />
        )}
      </InfraDetailDrawer>

      {/* Fuera del `overflow-hidden` no hace falta: HeroUI lo portaliza a
          `document.body`, así que abre por encima del drawer sin depender de
          dónde esté declarado. */}
      <PlansModal
        view={planModalView}
        onClose={() => setPlanModalView(null)}
        onSetView={setPlanModalView}
      />
    </div>
    </OpenPlanDetailProvider>
  );
}

function DashboardTab({
  model, isFetching, onBucketChange, onOpenRun,
}: {
  model: PipelineCostSummaryModel;
  isFetching: boolean;
  onBucketChange: (b: "day" | "week" | "month") => void;
  onOpenRun: (planId: number) => void;
}) {
  if (model.isEmpty) {
    return (
      <div className="py-12 text-center space-y-1">
        <p className="text-sm text-default-600">
          No hay corridas del pipeline con estos filtros.
        </p>
        <p className="text-xs text-default-400">
          Si esperabas ver datos, puede que las tablas del pipeline no estén
          provisionadas en este entorno.
        </p>
      </div>
    );
  }

  const time = model.timeComposition;

  return (
    <div
      className={`grid grid-cols-1 xl:grid-cols-2 gap-4 pb-2 transition-opacity ${
        isFetching ? "opacity-60" : ""
      }`}
    >
      <ChartCard
        title="Gasto en el tiempo"
        subtitle="Costo por período y cantidad de tickets"
        className="xl:col-span-2"
      >
        <PipelineCostOverTimeChart
          points={model.byPeriod}
          bucket={model.bucket}
          onBucketChange={onBucketChange}
        />
      </ChartCard>

      <ChartCard
        title="Costo por etapa"
        subtitle="Total, cantidad y promedio por corrida — en orden de flujo"
      >
        <PipelineCostBreakdownChart
          slices={model.byStage}
          palette={stagePalette}
          countLabel="corridas"
          ariaLabel="Costo por etapa del pipeline"
        />
      </ChartCard>

      <ChartCard
        title="Costo por servicio"
        subtitle="Qué backend consumió el presupuesto"
      >
        <PipelineCostDonut
          slices={model.byService}
          palette={servicePalette}
          totalUsd={model.totals.cost_usd}
          countLabel="tickets"
          ariaLabel="Costo por servicio"
        />
      </ChartCard>

      <ChartCard
        title="Costo por modelo"
        subtitle="Opus es el más caro por token"
      >
        <PipelineCostProportionStrip
          ariaLabel="Costo por modelo"
          segments={model.byModel.map((s, i) => ({
            key: s.key,
            label: s.label,
            value: s.costUsd,
            bg: modelPalette(s.key, i).bg,
            display: formatUsd(s.costUsd),
            rows: [{ label: "Corridas", value: String(s.count) }],
          }))}
          footnote="Strip y no dona: entre el modelo más caro y el más barato hay un factor de ~30×, y en una dona la rebanada chica sería invisible."
        />
      </ChartCard>

      <ChartCard
        title="Cómputo vs. espera"
        subtitle="Sobre el reloj de pared total"
      >
        <PipelineCostProportionStrip
          ariaLabel="Composición del tiempo"
          total={time.wallS}
          segments={[
            {
              key: "agent",
              label: "Cómputo del agente",
              value: time.agentS,
              bg: TIME_COMPOSITION_PALETTE.agent.bg,
              display: formatDurationSeconds(time.agentS),
            },
            {
              key: "idle",
              label: "Espera",
              value: time.idleS,
              bg: TIME_COMPOSITION_PALETTE.idle.bg,
              display: formatDurationSeconds(time.idleS),
            },
          ]}
          footnote="La espera es cola + humano contestando + recreate del sandbox. No cuesta plata: es información, no un problema."
        />
      </ChartCard>

      <ChartCard
        title="Los más caros"
        subtitle="Click para ver el desglose por etapa"
        className="xl:col-span-2"
      >
        <PipelineCostTopRunsList runs={model.topRuns} onOpenRun={onOpenRun} />
      </ChartCard>
    </div>
  );
}

function ChartCard({
  title, subtitle, children, className = "",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`bg-content1 border border-divider rounded-lg p-4 min-w-0 ${className}`}
    >
      <header className="mb-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {subtitle && (
          <p className="text-xs text-default-500 mt-0.5">{subtitle}</p>
        )}
      </header>
      {children}
    </section>
  );
}

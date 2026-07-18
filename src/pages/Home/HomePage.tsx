import { useCallback, useState } from "react";
import SelectorRangoFechas from "../../components/SelectorRangoFechas/SelectorRangoFechas";
import { calcularRangoPorPeriodo } from "../../components/SelectorRangoFechas/utils/calendar";
import { HeatmapWeekCard } from "./components/HeatmapWeekCard";
import { IdeasSummaryCard } from "./components/IdeasSummaryCard";
import { KindDistributionCard } from "./components/KindDistributionCard";
import { MyNotesInlineCard } from "./components/MyNotesInlineCard";
import { MySprintsCard } from "./components/MySprintsCard";
import { OngoingPlansListCard } from "./components/OngoingPlansListCard";
import { PipelineSummaryCard } from "./components/PipelineSummaryCard";

const DEFAULT_PERIODO_KEY = "mes-en-curso" as const;

/** Rango del período default ("Mes en curso"). Fuente de verdad única
 *  compartida entre el init de state y el reset del selector. */
function defaultRange(): { desde: string; hasta: string } {
  const r = calcularRangoPorPeriodo(DEFAULT_PERIODO_KEY);
  if (!r) return { desde: "", hasta: "" };
  return { desde: r.desde.toString(), hasta: r.hasta.toString() };
}

/** Dashboard informativo. Grid 20×15 con posiciones absolutas por card en
 *  xl (row 1 = header con título + rango de fechas). El período se aplica
 *  a las cards configurables (HeatmapWeekCard, OngoingPlansListCard). */
export function HomePage() {
  const initial = defaultRange();
  const [desde, setDesde] = useState(initial.desde);
  const [hasta, setHasta] = useState(initial.hasta);

  const handlePeriodChange = useCallback((d: string, h: string) => {
    setDesde(d);
    setHasta(h);
  }, []);

  const handlePeriodReset = useCallback(() => {
    const r = defaultRange();
    setDesde(r.desde);
    setHasta(r.hasta);
  }, []);

  return (
    <div className="flex flex-col h-full w-full p-3 gap-3 overflow-hidden">
      <div
        className="
          grid gap-3 flex-1 min-h-0
          grid-cols-1 md:grid-cols-2
          xl:grid-cols-[repeat(20,minmax(0,1fr))]
          xl:grid-rows-[repeat(15,minmax(0,1fr))]
          xl:auto-rows-auto
        "
      >
        {/* Header row — título + descripción + selector de rango */}
        <div className="flex items-center justify-between gap-3 min-h-0 xl:[grid-area:1/1/2/21] md:col-span-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground leading-tight">
              Dashboard
            </h1>
            <p className="text-sm text-default-500 leading-tight mt-0.5">
              Vista general del panel: trabajo del período, actividad del
              equipo y sprints en curso.
            </p>
          </div>
          <div className="w-full max-w-xs shrink-0">
            <SelectorRangoFechas
              desde={desde}
              hasta={hasta}
              onChange={handlePeriodChange}
              onReset={handlePeriodReset}
              label="Período"
              initialPeriodoKey={DEFAULT_PERIODO_KEY}
            />
          </div>
        </div>

        {/* div4 — Gráficos (donut de distribución por kind) */}
        <div className="min-h-0 xl:[grid-area:2/1/11/6]">
          <KindDistributionCard desde={desde} hasta={hasta} />
        </div>

        {/* div5 — Lista de items en el período (planes + bugs + FRs + directivas) */}
        <div className="min-h-0 xl:[grid-area:2/6/11/16]">
          <OngoingPlansListCard desde={desde} hasta={hasta} />
        </div>

        {/* div1 — Mis notas */}
        <div className="min-h-0 xl:[grid-area:2/16/8/21]">
          <MyNotesInlineCard />
        </div>

        {/* div2 — Ideas */}
        <div className="min-h-0 xl:[grid-area:8/16/12/21]">
          <IdeasSummaryCard />
        </div>

        {/* div3 — Mis sprints */}
        <div className="min-h-0 xl:[grid-area:12/16/16/21]">
          <MySprintsCard />
        </div>

        {/* div6 — Actividad, período configurable */}
        <div className="min-h-0 xl:[grid-area:11/1/16/10]">
          <HeatmapWeekCard desde={desde} hasta={hasta} />
        </div>

        {/* div7 — Pipeline */}
        <div className="min-h-0 xl:[grid-area:11/10/16/16]">
          <PipelineSummaryCard />
        </div>
      </div>
    </div>
  );
}

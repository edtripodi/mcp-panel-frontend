import { BarChart3, Table2, type LucideIcon } from "lucide-react";
import type { PipelineCostViewMode } from "../types/pipelineCostFilters";

interface TabDef {
  value: PipelineCostViewMode;
  label: string;
  icon: LucideIcon;
}

const TABS: TabDef[] = [
  { value: "dashboard", label: "Resumen", icon: BarChart3 },
  { value: "table", label: "Runs", icon: Table2 },
];

interface Props {
  value: PipelineCostViewMode;
  onChange: (v: PipelineCostViewMode) => void;
  /** Contador de tickets del filtro actual, para el badge de la tab Runs. */
  runsCount?: number | null;
  /** Controles alineados a la derecha de la misma fila (hoy: el rango de
   *  fechas). Van **fuera** del `role="tablist"` a propósito: un hijo que no
   *  es `role="tab"` adentro del tablist rompe la navegación por teclado del
   *  patrón ARIA. */
  rightSlot?: React.ReactNode;
}

/** Segmented control interno de la vista de costos.
 *
 *  Nav custom con `role="tablist"`, clonado de `ActivityHeatmapTabs` — **no
 *  `<Tabs>` de HeroUI**: la página vive en una cadena de alturas acotadas
 *  (`main h-screen → InfraestructuraPage h-full min-h-0 overflow-hidden`) sin
 *  scroll general, y el wrapper que HeroUI mete alrededor del panel rompe la
 *  propagación de `min-h-0` que mantiene el scroll adentro del contenido.
 *
 *  El patrón de 2 tabs es el que el CLAUDE.md §8 llama para dashboards densos:
 *  con 5 charts y una tabla de hasta 15 columnas, la cabecera 2-columnas de
 *  §10 se pisa contra esa misma cadena de alturas. */
export function PipelineCostViewTabs({
  value, onChange, runsCount, rightSlot,
}: Props) {
  return (
    <div className="flex items-end justify-between gap-3 flex-shrink-0 border-b border-divider">
      <nav role="tablist" aria-label="Vista de costos" className="flex gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const isActive = value === t.value;
          return (
            <button
              key={t.value}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onChange(t.value)}
              className={[
                "min-h-10 px-3 flex items-center gap-2 border-b-2 text-sm transition-colors",
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-default-500 hover:text-foreground hover:border-default-300",
              ].join(" ")}
            >
              <Icon size={15} />
              {t.label}
              {t.value === "table" && runsCount != null && (
                <span className="text-[11px] text-default-400 tabular-nums">
                  {runsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {rightSlot && <div className="mb-1 flex-shrink-0">{rightSlot}</div>}
    </div>
  );
}

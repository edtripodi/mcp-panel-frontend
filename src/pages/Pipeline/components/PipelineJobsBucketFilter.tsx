import type { ReactNode } from "react";
import { AppTooltip } from "../../../components/ChartTooltipCard";
import {
  JOB_BUCKET_LABELS, JOB_BUCKET_TOOLTIPS, PIPELINE_TAB_BUCKET_ORDER,
  type JobBucket,
} from "../utils/jobBuckets";

export interface PipelineJobsBucketFilterProps {
  value: JobBucket;
  onChange: (next: JobBucket) => void;
  /** Counts por bucket para la stage activa. Alimentado por
   *  `usePipelineSummary().countsByStage[stage]`. */
  counts: Record<JobBucket, number>;
  /** Contenido opcional a la derecha (típicamente `PlansFilters compact`). */
  rightSlot?: ReactNode;
}

/** Filtro secundario de la sección Pipeline embebida — chips con count por
 *  bucket UX (Todas / En curso / Esperando / Necesita humano / Terminadas).
 *  Es SECUNDARIO a las primary tabs `PipelineStageTabs`: la etapa la elige
 *  el user arriba, este filtro acota los jobs dentro de esa etapa.
 *
 *  Visualmente más chico que el `BucketBar` del sidebar-first layout para
 *  reflejar la jerarquía: la etapa es el eje, el bucket es un filtro. */
export function PipelineJobsBucketFilter({
  value, onChange, counts, rightSlot,
}: PipelineJobsBucketFilterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
      <div
        role="tablist"
        aria-label="Filtrar por estado del job"
        className="flex flex-wrap items-center gap-1"
      >
        <span className="text-xs text-default-500 mr-1">Filtro:</span>
        {PIPELINE_TAB_BUCKET_ORDER.map((b) => {
          const active = value === b;
          const count = counts[b];
          return (
            <AppTooltip
              key={b}
              variant="action"
              title={JOB_BUCKET_TOOLTIPS[b]}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange(b)}
                className={
                  "px-2.5 py-1 rounded-md text-xs transition inline-flex items-center gap-1.5 " + (
                    active
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-default-500 hover:text-foreground hover:bg-default-100"
                  )
                }
              >
                {JOB_BUCKET_LABELS[b]}
                <span
                  className={
                    "inline-flex items-center justify-center min-w-[1.25rem] h-4 "
                    + "px-1 rounded-full text-[10px] font-semibold tabular-nums "
                    + (active
                      ? "bg-primary/15 text-primary"
                      : "bg-default-100 text-default-600")
                  }
                  aria-label={`${count} items`}
                >
                  {count}
                </span>
              </button>
            </AppTooltip>
          );
        })}
      </div>
      {rightSlot && (
        <div className="ml-auto flex-shrink-0">{rightSlot}</div>
      )}
    </div>
  );
}
